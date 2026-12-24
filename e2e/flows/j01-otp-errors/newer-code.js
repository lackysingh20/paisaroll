// Asks the api for a newer code for the same number, as another phone would, so the code on this
// one stops working. Runs on the machine that runs Maestro, where the local api is on 8080 in both
// nightlies. The api takes one send in 30 seconds, so this first waits 31. It asks only once: a
// refused send counts towards the device's 10 a day too (run 51520417162 asked every second and
// used them up).
const from = Date.now() + 31000;
while (Date.now() < from);
const sent = http.post('http://127.0.0.1:8080/auth/otp/send', {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    phone: `+91${TEST_PHONE}`,
    deviceId: '00000000-0000-7000-8000-000000000004',
  }),
});
if (sent.status !== 202) throw new Error(`The api didn't send a newer code: ${sent.status}`);
