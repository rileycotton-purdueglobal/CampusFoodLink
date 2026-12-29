if (localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user')) {
  window.location.replace('../index.html');
}

let currentMode = 'signin';
let selectedRole = 'Student';

const modeButtons = document.querySelectorAll('.mode-btn');
const roleButtons = document.querySelectorAll('.role-btn');
const signupFields = document.getElementById('signup-fields');
const firstNameInput = document.getElementById('first-name');
const lastNameInput = document.getElementById('last-name');
const accessCodeInput = document.getElementById('access-code');
const emailInput = document.getElementById('email');
const submitBtn = document.getElementById('submit-btn');
const errorBox = document.getElementById('error-box');

const emailPlaceholders = {
  Student: 'student@campus.edu',
  Vendor: 'bob@campus.edu',
  Administrator: 'admin@campus.edu'
};

const codePlaceholders = {
  Student: 'e.g. STUDENT2026',
  Vendor: 'e.g. VENDOR2026',
  Administrator: 'e.g. ADMIN2026'
};

// Keeps sign-in versus signup fields and role-specific placeholders synchronized.
function updateFormUI() {
  const isSignup = currentMode === 'signup';
  signupFields.hidden = !isSignup;
  firstNameInput.required = isSignup;
  lastNameInput.required = isSignup;
  accessCodeInput.required = isSignup;

  emailInput.placeholder = emailPlaceholders[selectedRole];
  accessCodeInput.placeholder = codePlaceholders[selectedRole];
  submitBtn.textContent = isSignup
    ? `Create ${selectedRole} Account`
    : `Sign in as ${selectedRole}`;
  errorBox.style.display = 'none';
}

modeButtons.forEach((btn) => {
  // Switches the authentication mode and refreshes the form for that mode.
  btn.addEventListener('click', () => {
    modeButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentMode = btn.dataset.mode;
    updateFormUI();
  });
});

roleButtons.forEach((btn) => {
  // Switches the account role and applies its matching access-code placeholder.
  btn.addEventListener('click', () => {
    roleButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedRole = btn.dataset.role;
    updateFormUI();
  });
});

// Submits signup or login data and persists the returned user in local or session storage.
document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  errorBox.style.display = 'none';

  const email = emailInput.value.trim();
  const password = document.getElementById('password').value;
  const remember = document.getElementById('remember-me').checked;

  const endpoint = currentMode === 'signup' ? '/api/signup' : '/api/login';
  const payload =
    currentMode === 'signup'
      ? {
          firstName: firstNameInput.value.trim(),
          lastName: lastNameInput.value.trim(),
          email,
          password,
          role: selectedRole,
          accessCode: accessCodeInput.value.trim()
        }
      : {
          email,
          password,
          role: selectedRole, remember
        };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    let data = await res.json();
      if (data.ok && currentMode === 'signup') {
        const loginRes = await fetch('/api/login', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,role:selectedRole,remember})});
        data = await loginRes.json();
      }

    if (!data.ok) {
      errorBox.textContent = data.error;
      errorBox.style.display = 'block';
      return;
    }

    const storage = remember ? localStorage : sessionStorage;
    storage.setItem('cfl_user', JSON.stringify(data.user));

window.location.href = data.user.role === 'Vendor'
  ? 'manage-vendor.html'
  : '../index.html';
  } catch (err) {
    errorBox.textContent = 'Network error connecting to server.';
    errorBox.style.display = 'block';
  }
});
