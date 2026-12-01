// Main App Entry Point
import { CustomerApp } from './customer.js';
import { AdminApp } from './admin.js';

const root = document.getElementById('app-root');
const btnCustomer = document.getElementById('mode-customer-btn');
const btnAdmin = document.getElementById('mode-admin-btn');
const offlineBanner = document.getElementById('offline-banner');

const customerApp = new CustomerApp(root);
const adminApp = new AdminApp(root);

let currentMode = 'customer';

function setMode(mode) {
  currentMode = mode;
  document.body.classList.toggle('mode-admin', mode === 'admin');
  btnCustomer.classList.toggle('active', mode === 'customer');
  btnAdmin.classList.toggle('active', mode === 'admin');
  if (mode === 'customer') {
    customerApp.render();
  } else {
    adminApp.render();
  }
}

btnCustomer.addEventListener('click', () => setMode('customer'));
btnAdmin.addEventListener('click', () => setMode('admin'));

function updateOnlineState() {
  const online = navigator.onLine;
  offlineBanner.classList.toggle('hidden', online);
  if (currentMode === 'customer') customerApp.render();
}

window.addEventListener('online', updateOnlineState);
window.addEventListener('offline', updateOnlineState);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Initial render
updateOnlineState();
setMode('customer');
