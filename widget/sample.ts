// A representative Open-Meteo response: a wet Sunday afternoon that clears in
// the evening. Used for the manifest's default data and as a test fixture.

export const SAMPLE_OPEN_METEO = {
  current: {
    time: '2026-12-06T14:15',
    temperature_2m: 9.4,
    apparent_temperature: 6.2,
    weather_code: 61,
    wind_speed_10m: 17.6,
    wind_direction_10m: 224,
    is_day: 1,
    relative_humidity_2m: 87,
    surface_pressure: 1005.4,
  },
  hourly: {
    time: Array.from({ length: 48 }, (_, i) => {
      const day = i < 24 ? '06' : '07'
      return `2026-12-${day}T${String(i % 24).padStart(2, '0')}:00`
    }),
    temperature_2m: [
      5.1, 4.8, 4.6, 4.9, 5.0, 5.2, 5.4, 5.6, 6.0, 6.8, 7.9, 8.7, 9.6, 10.6, 9.6, 9.1, 8.2, 7.9, 7.4, 6.6, 6.1, 5.8, 5.6, 5.4,
      5.2, 5.0, 4.8, 4.6, 4.4, 4.3, 4.2, 4.4, 5.0, 6.1, 7.2, 8.0, 8.5, 8.8, 8.6, 8.0, 7.2, 6.5, 6.0, 5.7, 5.5, 5.3, 5.1, 5.0,
    ],
    weather_code: [
      3, 3, 3, 3, 3, 3, 3, 3, 3, 51, 61, 61, 61, 61, 61, 61, 3, 3, 2, 1, 0, 0, 0, 0,
      0, 0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
    ],
    precipitation_probability: [
      5, 5, 5, 5, 5, 5, 10, 10, 15, 40, 65, 75, 80, 85, 80, 70, 25, 15, 10, 5, 5, 5, 5, 5,
      5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5,
    ],
  },
  // Oslo's real sun times and UV for these dates.
  daily: {
    time: ['2026-12-06', '2026-12-07'],
    uv_index_max: [0.45, 0.4],
    sunrise: ['2026-12-06T09:00', '2026-12-07T09:02'],
    sunset: ['2026-12-06T15:15', '2026-12-07T15:14'],
  },
}

export const SAMPLE_PLACE = 'oslo'
