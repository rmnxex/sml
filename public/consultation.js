const form = document.querySelector('.inquiry-form');
const submitButton = form.querySelector('button[type="submit"]');
const feedback = form.querySelector('.form-feedback');
const signIn = form.querySelector('.sign-in');
const copyAddress = document.querySelector('#salin-alamat');
const address = document.querySelector('#alamat-kantor');
const copyFeedback = document.querySelector('.copy-feedback');
let previousPayload;
let requestId;

copyAddress.hidden = !navigator.clipboard;
copyAddress.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(address.innerText);
    copyFeedback.textContent = 'Alamat disalin.';
  } catch {
    copyFeedback.textContent = 'Pilih dan salin teks alamat di atas.';
  }
});

submitButton.disabled = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  submitButton.disabled = true;
  signIn.hidden = true;
  feedback.dataset.type = '';
  feedback.textContent = 'Mengirim permintaan…';
  const values = Object.fromEntries(new FormData(form));
  const payload = JSON.stringify(values);
  if (previousPayload !== payload) {
    requestId = crypto.randomUUID();
    previousPayload = payload;
  }

  try {
    const response = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, id: requestId }),
    });
    const result = await response.json();
    if (!response.ok) {
      signIn.hidden = response.status !== 401;
      throw new Error(result.error);
    }
    feedback.dataset.type = 'success';
    feedback.textContent = 'Permintaan Anda sudah diterima.';
    if (JSON.stringify(Object.fromEntries(new FormData(form))) === payload) form.reset();
    previousPayload = undefined;
  } catch (error) {
    feedback.dataset.type = 'error';
    feedback.textContent = error instanceof SyntaxError || error instanceof TypeError
      ? 'Pengiriman belum terkonfirmasi. Silakan coba lagi.'
      : error.message;
  } finally {
    submitButton.disabled = false;
  }
});
