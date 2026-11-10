import { formatTime } from './time-field.js';
import { icon } from './icons.js';
import { esc } from './model.js';
import { today, validCity } from './personal-model.js';
import { emptyLine, lifeButton } from './personal-views.js';

async function weatherRequest(endpoint, params, signal) {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(`${endpoint}?${new URLSearchParams(params)}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  if (!response.ok) throw new Error('Weather service unavailable');
  return response.json();
}

export async function searchCities(name, lang, signal) {
  const data = await weatherRequest('https://geocoding-api.open-meteo.com/v1/search', { name, language: lang, count: '8' }, signal);
  return (data.results ?? []).map(({ name, admin1, country, latitude, longitude }) => ({
    name, region: [...new Set([admin1, country].filter(part => part && part !== name))].join(', '), latitude, longitude
  })).filter(validCity);
}

export async function fetchForecast(city) {
  const data = await weatherRequest('https://api.open-meteo.com/v1/forecast', {
    latitude: city.latitude, longitude: city.longitude, timezone: 'auto', forecast_days: 1,
    current: 'temperature_2m,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day'
  });
  const { hourly, current } = data;
  if (!hourly?.time?.length || !Number.isFinite(current?.temperature_2m) ||
    !['temperature_2m', 'weather_code', 'precipitation_probability', 'is_day'].every(key => Array.isArray(hourly[key]))) {
    throw new Error('Forecast missing');
  }
  return data;
}

function condition(code, day) {
  if (code === 0) return [day ? 'sun' : 'moon', 'weatherClear'];
  if (code <= 3) return ['weatherCloud', 'weatherCloud'];
  if (code <= 48) return ['weatherCloud', 'weatherFog'];
  if (code >= 95) return ['weatherStorm', 'weatherStorm'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['weatherSnow', 'weatherSnow'];
  return ['weatherRain', 'weatherRain'];
}

const degrees = value => Number.isFinite(value) ? Math.round(value) + '°' : '—';
function forecastView(data, t, lang) {
  const { current, hourly } = data;
  const [symbol, description] = condition(current.weather_code, current.is_day);
  const temperatures = hourly.temperature_2m.filter(Number.isFinite);
  const range = temperatures.length ? `${degrees(Math.min(...temperatures))} / ${degrees(Math.max(...temperatures))}` : '—';
  return `<div class="life-forecast-current">${icon(symbol)}<strong>${degrees(current.temperature_2m)}</strong>
    <div><span>${t(description)}</span><small>${range}</small></div></div>
    <ol class="life-hours" tabindex="0" aria-label="${t('hourlyWeather')}">${hourly.time.map((time, i) => {
      const [iconName, label] = condition(hourly.weather_code[i], hourly.is_day[i]);
      const rain = hourly.precipitation_probability[i];
      return `<li><time>${esc(formatTime(time.slice(11, 16),lang))}</time><span role="img" aria-label="${t(label)}" title="${t(label)}">${icon(iconName)}</span>
        <strong>${degrees(hourly.temperature_2m[i])}</strong><small title="${t('precipitation')}">${Number.isFinite(rain) ? rain + '%' : '—'}</small></li>`;
    }).join('')}</ol>`;
}

export function mountWeather(t, language) {
  let cache;
  function show(container, city, retry = false) {
    if (!city) {
      container.innerHTML = `${emptyLine('pin', t('weatherIntro'))}${lifeButton('city', 'pin', t('chooseCity'))}`;
      return;
    }
    const key = `${city.latitude},${city.longitude},${today()}`;
    if (retry || cache?.key !== key || (cache.data && Date.now() - cache.updated > 15 * 60 * 1000)) {
      const entry = { key };
      entry.request = fetchForecast(city).then(data => {
        entry.data = data;
        entry.updated = Date.now();
      }).catch(() => { entry.error = true; });
      cache = entry;
    }
    const entry = cache;
    const paint = () => {
      if (!container.isConnected || cache !== entry) return;
      container.innerHTML = `<div class="life-weather-location">${icon('pin')}<strong>${esc(city.name)}</strong>
        <span>${esc(city.region)}</span></div>
        ${entry.data ? forecastView(entry.data, t, language()) :
        entry.error ? `${emptyLine('weatherCloud', t('weatherError'))}${lifeButton('weather-retry', 'refresh', t('retryWeather'))}` :
        `<p class="life-weather-status">${t('weatherLoading')}</p>`}
        <a class="life-weather-source" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>`;
    };
    paint();
    if (!entry.data && !entry.error) entry.request.then(paint);
  }
  return show;
}
