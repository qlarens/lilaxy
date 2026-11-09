import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseDevicePreference,publishAccountPreferences,readDevicePreferences,resolveTheme} from '../dist/preferences.js';

function device(t,hostname='app.lilaxy.com',protocol='https:'){
  const values=new Map(), writes=[];
  const oldDocument=globalThis.document, oldLocation=globalThis.location;
  globalThis.location={hostname,protocol};
  globalThis.document={
    get cookie(){return [...values.values()].join('; ');},
    set cookie(line){writes.push(line);const [pair]=line.split(';');values.set(pair.split('=')[0],pair);}
  };
  t.after(()=>{
    if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;
    if(oldLocation===undefined)delete globalThis.location;else globalThis.location=oldLocation;
  });
  return writes;
}

test('shared device preferences preserve explicit homepage choices until the app applies them',t=>{
  const writes=device(t);
  publishAccountPreferences({lang:'ru',theme:'dark'});
  assert.deepEqual(readDevicePreferences(),{lang:'ru',theme:'dark'});
  assert.deepEqual(readDevicePreferences(true),{});
  assert.match(writes[0],/Domain=lilaxy\.com; Secure$/);

  location.hostname='www.lilaxy.com';
  chooseDevicePreference('lang','uk');
  location.hostname='app.lilaxy.com';
  publishAccountPreferences({lang:'en',theme:'light'});
  assert.deepEqual(readDevicePreferences(),{lang:'uk',theme:'light'});
  assert.deepEqual(readDevicePreferences(true),{lang:'uk'});

  publishAccountPreferences({lang:'uk',theme:'light'},['lang']);
  assert.deepEqual(readDevicePreferences(true),{});
  assert.deepEqual(readDevicePreferences(),{lang:'uk',theme:'light'});

  publishAccountPreferences({lang:'en',theme:'system'});
  assert.deepEqual(readDevicePreferences(),{lang:'en',theme:'system'});
});

test('invalid cookie values are ignored and local previews use host-only preferences',t=>{
  const writes=device(t,'localhost','http:');
  chooseDevicePreference('theme','dark; Domain=example.com');
  chooseDevicePreference('toString','ru');
  assert.deepEqual(writes,[]);
  document.cookie='lilaxy_lang=xx';
  assert.deepEqual(readDevicePreferences(),{});
  chooseDevicePreference('theme','system');
  assert.match(writes.at(-1),/^lilaxy_theme=!system;/);
  assert.doesNotMatch(writes.at(-1),/Domain=|Secure/);
  assert.equal(resolveTheme('system',true),'dark');
  assert.equal(resolveTheme('system',false),'light');
  assert.equal(resolveTheme('light',true),'light');
});
