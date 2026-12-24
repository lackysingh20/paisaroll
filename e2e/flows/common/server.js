// Stops or starts the local api (SERVER: stop, start) through e2e/fixtures/api-switch.mjs, which runs
// it in the iOS nightly. The script runs on the machine that runs Maestro, beside the api.
const res = http.post(`http://127.0.0.1:8070/${SERVER}`, { body: '' });
if (res.status !== 200) throw new Error(`The api didn't ${SERVER}: ${res.status} ${res.body}`);
