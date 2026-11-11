import './confirmDelete.css';

let confirmationOpen = false;

// Await this before changing data. Cancel, Escape and backdrop clicks all decline.
export function requestDeleteConfirmation(message) {
  if (confirmationOpen) return Promise.resolve(false);
  confirmationOpen = true;
  return new Promise(resolve => {
    const kh = ['km', 'kh'].includes(document.documentElement.lang);
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const dialog = document.createElement('dialog');
    dialog.className = 'delete-confirmation-dialog';
    dialog.setAttribute('aria-labelledby', 'delete-confirmation-title');
    dialog.setAttribute('aria-describedby', 'delete-confirmation-message');
    const title = document.createElement('h2');
    title.id = 'delete-confirmation-title';
    title.textContent = kh ? 'បញ្ជាក់ការលុប' : 'Confirm Delete';
    const description = document.createElement('p');
    description.id = 'delete-confirmation-message';
    description.textContent = typeof message === 'object' && message !== null
      ? (kh ? message.kh || message.km || message.en : message.en)
      : message || (kh ? 'តើអ្នកប្រាកដថាចង់លុបធាតុនេះមែនទេ?' : 'Are you sure you want to delete this item?');
    const actions = document.createElement('div');
    actions.className = 'delete-confirmation-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = kh ? 'បោះបង់' : 'Cancel';
    cancel.autofocus = true;
    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = 'delete-confirmation-submit';
    confirm.textContent = kh ? 'បញ្ជាក់ការលុប' : 'Confirm Delete';
    let settled = false;
    const finish = accepted => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      document.body.style.overflow = previousOverflow;
      confirmationOpen = false;
      previousFocus?.focus({ preventScroll: true });
      resolve(accepted);
    };
    cancel.addEventListener('click', () => finish(false));
    confirm.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    dialog.addEventListener('close', () => finish(false));
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) finish(false);
    });
    actions.append(cancel, confirm);
    dialog.append(title, description, actions);
    document.body.append(dialog);
    document.body.style.overflow = 'hidden';
    try { dialog.showModal(); cancel.focus(); }
    catch { finish(false); }
  });
}
