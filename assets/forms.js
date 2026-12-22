(() => {
  const form = document.querySelector('[data-tazi-form]');
  if (!form) return;

  // A transition frame supplies the original page URL through this marker.
  const marker = document.querySelector('meta[name="tazi-document-url"]');
  const pageUrl = new URL(marker?.content || location.href);
  const enquiryType = form.elements.namedItem('enquiry_type');
  const sector = form.elements.namedItem('sector');
  for (const [field, value] of [[enquiryType, pageUrl.searchParams.get('type')], [sector, pageUrl.searchParams.get('sector')]]) {
    if (field && value && [...field.options].some(option => option.value === value)) field.value = value;
  }

  const file = form.querySelector('input[type="file"]');
  const error = document.getElementById('cv-error');
  function validateFile() {
    if (!file) return true;
    const selected = file.files[0];
    let message = '';
    if (selected && !/\.(pdf|doc|docx)$/i.test(selected.name)) message = 'Please choose a PDF or Word document (.pdf, .doc or .docx).';
    else if (selected && selected.size === 0) message = 'This file is empty. Please choose your CV again.';
    else if (selected && selected.size > 10000000) message = 'Your CV must be 10 MB or smaller. Please choose a smaller file.';
    file.setCustomValidity(message);
    file.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (error) { error.textContent = message; error.hidden = !message; }
    return !message;
  }
  file?.addEventListener('change', validateFile);

  const submit = form.querySelector('button[type="submit"]');
  const originalLabel = submit.textContent;
  function resetSubmit() {
    submit.disabled = false;
    submit.textContent = originalLabel;
    form.removeAttribute('aria-busy');
  }
  form.addEventListener('submit', event => {
    if (!validateFile() || !form.checkValidity()) {
      event.preventDefault();
      form.reportValidity();
      return;
    }
    // Use native multipart POST: FormSubmit handles CAPTCHA and the redirect.
    // target="_top" also works when the site's transition shell embeds this page.
    submit.disabled = true;
    submit.textContent = 'Opening security check…';
    form.setAttribute('aria-busy', 'true');
    setTimeout(resetSubmit, 20000);
  });
  addEventListener('pageshow', resetSubmit);
})();
