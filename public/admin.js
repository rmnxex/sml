const services = {
  migas: 'Asuransi Minyak & Gas',
  umum: 'Asuransi Umum & Kesehatan',
  jaminan: 'Bank Guarantee & Surety Bond',
  konstruksi: 'Konstruksi & Kontraktor',
  lainnya: 'Lainnya',
};
const statuses = { baru: 'Baru', diproses: 'Diproses', selesai: 'Selesai' };
const list = document.querySelector('#inquiries');
const nextButton = document.querySelector('#next');
const refresh = document.querySelector('#refresh');
const notice = document.querySelector('#inbox-notice');
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
let nextPage;

function text(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function renderInquiry(row) {
  const card = document.createElement('article');
  card.className = 'inbox-card';
  const details = text('p', [row.email, row.company, dateFormat.format(row.created_at)].filter(Boolean).join(' · '));
  details.className = 'form-hint';
  const message = text('p', row.message);
  message.className = 'inbox-message';

  const form = document.createElement('form');
  form.className = 'status-form';
  const label = text('label', 'Status');
  const select = document.createElement('select');
  for (const [value, title] of Object.entries(statuses)) select.add(new Option(title, value));
  select.value = row.status;
  label.append(select);
  const save = text('button', 'Simpan Status');
  save.type = 'submit';
  save.className = 'button button-top';
  const feedback = text('p', '');
  feedback.setAttribute('role', 'status');
  feedback.className = 'form-feedback';
  form.append(label, save, feedback);
  card.append(text('h2', row.name), details, text('p', services[row.service]), message, form);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    save.disabled = true;
    feedback.textContent = 'Menyimpan…';
    feedback.dataset.type = '';
    try {
      const result = await fetch(`/api/admin/inquiries/${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: select.value, updated_at: row.updated_at }),
      });
      const data = await result.json();
      if (!result.ok) throw new Error(data.error);
      row.updated_at = data.updated_at;
      feedback.textContent = 'Status disimpan.';
      feedback.dataset.type = 'success';
    } catch (error) {
      feedback.textContent = error instanceof TypeError || error instanceof SyntaxError ? 'Status belum tersimpan.' : error.message;
      feedback.dataset.type = 'error';
    } finally {
      save.disabled = false;
    }
  });
  return card;
}

async function loadInquiries(append = false) {
  refresh.disabled = nextButton.disabled = true;
  notice.dataset.type = '';
  notice.textContent = 'Memuat permintaan…';
  try {
    const url = append && nextPage ? `/api/admin/inquiries?${nextPage}` : '/api/admin/inquiries';
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    if (!append) list.replaceChildren();
    list.append(...data.rows.map(renderInquiry));
    nextPage = data.next;
    nextButton.hidden = !nextPage;
    notice.textContent = list.childElementCount ? `${list.childElementCount} permintaan ditampilkan.` : 'Belum ada permintaan konsultasi.';
  } catch (error) {
    notice.dataset.type = 'error';
    notice.textContent = error instanceof TypeError || error instanceof SyntaxError ? 'Daftar gagal dimuat.' : error.message;
  } finally {
    refresh.disabled = nextButton.disabled = false;
  }
}

refresh.addEventListener('click', () => loadInquiries());
nextButton.addEventListener('click', () => loadInquiries(true));
loadInquiries();
