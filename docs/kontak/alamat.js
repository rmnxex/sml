const copyAddress = document.querySelector('#salin-alamat');
const address = document.querySelector('#alamat-kantor');
const copyFeedback = document.querySelector('.copy-feedback');

copyAddress.hidden = !navigator.clipboard;
copyAddress.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(address.innerText);
    copyFeedback.textContent = 'Alamat disalin.';
  } catch {
    copyFeedback.textContent = 'Pilih dan salin teks alamat di atas.';
  }
});

