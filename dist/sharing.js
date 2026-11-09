import { esc } from './model.js';
import { openDialog } from './dialogs.js';

export function collaborationDialogs({api, t, prepare, refresh}) {
  function invite(project) {
    openDialog({title:t('inviteUser'), subtitle:project.name, t,
      body:`<label>${t('findPerson')}<input name="query" type="search" maxlength="254" required autofocus autocomplete="off"></label>
        <div class="sharing-list" data-people aria-live="polite"></div><p class="auth-error" data-share-error role="alert"></p>`,
      footer:`<button type="button" class="secondary-button" data-action="close-dialog">${t('close')}</button>
        <button type="submit" class="primary-button">${t('search')}</button>`,
      onSubmit:async (form, dialog) => {
        const list = dialog.querySelector('[data-people]'), submit = dialog.querySelector('[type=submit]');
        const feedback = dialog.querySelector('[data-share-error]');
        feedback.textContent = '';
        submit.disabled = true;
        list.textContent = t('loading');
        try {
          const {people} = await api('people?q='+encodeURIComponent(form.get('query')));
          list.innerHTML = people.length ? people.map(person =>
            `<div class="sharing-row"><span><strong>${esc(person.displayName || person.username || t('foundAccount'))}</strong>
            ${person.username ? `<small>@${esc(person.username)}</small>` : ''}</span>
            <button type="button" class="secondary-button" data-recipient="${esc(person.id)}">${t('inviteUser')}</button></div>`).join('') : t('noPeople');
          list.querySelectorAll('[data-recipient]').forEach(button => {
            button.onclick = async () => {
              feedback.textContent = '';
              button.disabled = true;
              try {
                await prepare();
                await api('project-invitations','POST',{projectId:project.id,recipient:button.dataset.recipient});
                button.textContent = t('invitationSent');
                await refresh(true);
              } catch (error) {
                feedback.textContent = t(error.message);
                button.disabled = false;
              }
            };
          });
        } catch (error) {
          list.textContent = t(error.message);
        } finally {
          submit.disabled = false;
        }
      }});
  }

  function notifications() {
    openDialog({title:t('notifications'), t, body:`<div class="sharing-list" data-inbox aria-live="polite">${t('loading')}</div><p class="auth-error" data-share-error role="alert"></p>`,
      footer:`<button type="button" class="secondary-button" data-action="close-dialog" autofocus>${t('close')}</button>`});
    const list = document.querySelector('[data-inbox]'), feedback = document.querySelector('[data-share-error]');
    async function load() {
      try {
        const {notifications} = await api('notifications');
        list.innerHTML = notifications.length ? notifications.map(item =>
          `<div class="sharing-row" data-invite="${esc(item.id)}"><span><strong>${esc(item.project)}</strong>
          <small>${t('invitedBy')} ${esc(item.sender)}</small></span><div>
          <button type="button" class="secondary-button" data-response="decline">${t('declineInvite')}</button>
          <button type="button" class="primary-button" data-response="accept">${t('acceptInvite')}</button></div></div>`).join('') : t('noNotifications');
      } catch (error) {
        list.textContent = t(error.message);
      }
    }
    list.onclick = async event => {
      const button = event.target.closest('[data-response]');
      if (!button) return;
      const row = button.closest('[data-invite]');
      const buttons = [...row.querySelectorAll('button')];
      feedback.textContent = '';
      buttons.forEach(button => button.disabled = true);
      try {
        await prepare();
        await api('project-invitations','PUT',{id:row.dataset.invite,accept:button.dataset.response === 'accept'});
        await refresh(true);
        await load();
        if (list.isConnected) (list.querySelector('button') || document.querySelector('#editor [data-action="close-dialog"]'))?.focus();
      } catch (error) {
        feedback.textContent = t(error.message);
        buttons.forEach(button => button.disabled = false);
      }
    };
    load();
  }
  return {invite, notifications};
}
