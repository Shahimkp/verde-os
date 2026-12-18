(function () {
  'use strict';

  const META_START = '<!--PROFILE_META:';
  const META_END = ':PROFILE_META-->';

  function parseProfileMetaFromNotes(notes) {
    if (!notes || typeof notes !== 'string') return { bio: '', avatarUrl: '', rawNotes: '' };
    const idxStart = notes.indexOf(META_START);
    const idxEnd = notes.indexOf(META_END);
    if (idxStart === -1 || idxEnd === -1 || idxEnd <= idxStart) {
      return { bio: '', avatarUrl: '', rawNotes: notes };
    }
    const jsonStr = notes.slice(idxStart + META_START.length, idxEnd).trim();
    const rawNotes = (notes.slice(0, idxStart) + notes.slice(idxEnd + META_END.length)).trim();
    try {
      const parsed = JSON.parse(jsonStr);
      return {
        bio: typeof parsed.bio === 'string' ? parsed.bio : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
        rawNotes: rawNotes
      };
    } catch (e) {
      return { bio: '', avatarUrl: '', rawNotes: rawNotes };
    }
  }

  function packProfileMetaIntoNotes(existingNotes, meta) {
    const parsed = parseProfileMetaFromNotes(existingNotes);
    const cleanPayload = {
      bio: meta.bio || '',
      avatarUrl: meta.avatarUrl || ''
    };
    const metaTag = META_START + JSON.stringify(cleanPayload) + META_END;
    return parsed.rawNotes ? (parsed.rawNotes + '\n' + metaTag) : metaTag;
  }

  function getInitials(name) {
    if (!name) return 'SH';
    return String(name).trim().split(/\s+/).map(function (w) { return w[0]; }).join('').substring(0, 2).toUpperCase() || 'SH';
  }

  function getSessionUser() {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getSession === 'function') {
      const u = window.VERDE_SESSION.getSession();
      if (u) return u;
    }
    try {
      return JSON.parse(localStorage.getItem('verde_session') || 'null');
    } catch (e) {
      return null;
    }
  }

  function findMatchingEmployee(employees, user) {
    if (!Array.isArray(employees) || !user) return null;
    const empId = String(user.employeeId || user.id || '').trim().toLowerCase();
    const email = String(user.email || user.userId || '').trim().toLowerCase();
    return employees.find(function (e) {
      if (!e || e.isDeleted) return false;
      const eid = String(e.id || '').trim().toLowerCase();
      const eEmail = String(e.email || '').trim().toLowerCase();
      return (empId && eid === empId) || (email && eEmail === email);
    }) || null;
  }

  let currentAvatarDataUrl = '';
  let dirtyFields = false;

  function renderAvatarPreview(name, avatarUrl) {
    const previewEl = document.getElementById('profile-avatar-preview');
    const removeBtn = document.getElementById('btn-remove-photo');
    if (!previewEl) return;

    if (avatarUrl) {
      previewEl.innerHTML = '';
      const img = document.createElement('img');
      img.src = avatarUrl;
      img.alt = name || 'Profile photo';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;';
      img.onerror = function () {
        previewEl.textContent = getInitials(name);
      };
      previewEl.appendChild(img);
      if (removeBtn) removeBtn.style.display = 'inline-flex';
    } else {
      previewEl.textContent = getInitials(name);
      if (removeBtn) removeBtn.style.display = 'none';
    }
  }

  function populateProfileForm(force) {
    if (dirtyFields && !force) return;
    const user = getSessionUser();
    if (!user) return;

    let employees = [];
    try {
      employees = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]');
    } catch (e) { employees = []; }
    const emp = findMatchingEmployee(employees, user);
    const meta = emp ? parseProfileMetaFromNotes(emp.notes) : { bio: '', avatarUrl: '' };

    const displayName = user.name || (emp && emp.name) || 'Member';
    const bio = (user.bio !== undefined && user.bio !== '') ? user.bio : (meta.bio || '');
    const avatarUrl = user.avatarUrl || meta.avatarUrl || '';
    const email = user.email || (emp && emp.email) || '';
    const role = user.role || (emp && emp.role) || 'Member';
    const dept = (emp && emp.department) || user.workspace || 'VERDE LABS';

    currentAvatarDataUrl = avatarUrl;

    const inpName = document.getElementById('inp-profile-name');
    const inpBio = document.getElementById('inp-profile-bio');
    const inpEmail = document.getElementById('inp-profile-email');
    const inpRole = document.getElementById('inp-profile-role');
    const inpDept = document.getElementById('inp-profile-dept');

    if (inpName) inpName.value = displayName;
    if (inpBio) inpBio.value = bio;
    if (inpEmail) inpEmail.value = email || '—';
    if (inpRole) inpRole.value = role;
    if (inpDept) inpDept.value = dept;

    renderAvatarPreview(displayName, currentAvatarDataUrl);
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read image file')); };
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = function () { reject(new Error('Invalid image file')); };
        img.onload = function () {
          const maxSize = 240;
          let w = img.width;
          let h = img.height;
          if (w > h && w > maxSize) {
            h = Math.round((h * maxSize) / w);
            w = maxSize;
          } else if (h >= w && h > maxSize) {
            w = Math.round((w * maxSize) / h);
            h = maxSize;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function saveProfileChanges() {
    const inpName = document.getElementById('inp-profile-name');
    const inpBio = document.getElementById('inp-profile-bio');
    const saveBtn = document.getElementById('btn-save-profile');

    const newName = inpName ? inpName.value.trim() : '';
    const newBio = inpBio ? inpBio.value.trim() : '';

    if (!newName) {
      if (window.VerdeToast) window.VerdeToast.error('Name cannot be empty.');
      return;
    }

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
    }

    const initials = getInitials(newName);
    let updatedUser = null;
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.updateProfile === 'function') {
      updatedUser = window.VERDE_SESSION.updateProfile({
        name: newName,
        initials: initials,
        avatarUrl: currentAvatarDataUrl || '',
        bio: newBio
      });
    } else {
      updatedUser = getSessionUser() || {};
      updatedUser.name = newName;
      updatedUser.initials = initials;
      updatedUser.avatarUrl = currentAvatarDataUrl || '';
      updatedUser.bio = newBio;
      try { localStorage.setItem('verde_session', JSON.stringify(updatedUser)); } catch (e) { }
    }

    // Sync to team_employees (localStorage + Supabase + Firestore)
    let employees = [];
    try { employees = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'); } catch (e) { employees = []; }
    const emp = findMatchingEmployee(employees, updatedUser);
    const promises = [];

    if (emp) {
      emp.name = newName;
      emp.initials = initials;
      emp.notes = packProfileMetaIntoNotes(emp.notes, { bio: newBio, avatarUrl: currentAvatarDataUrl || '' });
      window._verdeMemoryStorage = window._verdeMemoryStorage || {};
      window._verdeMemoryStorage['verde_os_team_employees'] = JSON.stringify(employees);
      try { localStorage.setItem('verde_os_team_employees', JSON.stringify(employees)); } catch (e) { }
      try { window.dispatchEvent(new CustomEvent('verde:employees-updated', { detail: employees })); } catch (e) { }

      if (typeof window.verdeSupabaseUpsert === 'function') {
        promises.push(window.verdeSupabaseUpsert('team_employees', emp).catch(function () { }));
      }
      if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
        try {
          promises.push(window.verdeFirestore.collection('team_employees').doc(emp.id).set(emp, { merge: true }).catch(function () { }));
        } catch (e) { }
      }
    }

    Promise.all(promises).finally(function () {
      dirtyFields = false;
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Profile';
      }
      if (window.VerdeToast) {
        window.VerdeToast.success('Personal profile updated!');
      }
    });
  }

  function initProfilePage() {
    populateProfileForm(true);

    const inpName = document.getElementById('inp-profile-name');
    const inpBio = document.getElementById('inp-profile-bio');
    const inpPhoto = document.getElementById('inp-profile-photo');
    const btnUpload = document.getElementById('btn-upload-photo');
    const btnRemove = document.getElementById('btn-remove-photo');
    const btnSave = document.getElementById('btn-save-profile');

    if (inpName) {
      inpName.addEventListener('input', function () {
        dirtyFields = true;
        renderAvatarPreview(this.value.trim(), currentAvatarDataUrl);
      });
    }
    if (inpBio) {
      inpBio.addEventListener('input', function () {
        dirtyFields = true;
      });
    }
    if (btnUpload && inpPhoto) {
      btnUpload.addEventListener('click', function () {
        inpPhoto.click();
      });
      inpPhoto.addEventListener('change', function () {
        const file = this.files && this.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
          if (window.VerdeToast) window.VerdeToast.error('Please choose an image smaller than 5 MB.');
          return;
        }
        compressImageFile(file).then(function (dataUrl) {
          dirtyFields = true;
          currentAvatarDataUrl = dataUrl;
          const nameVal = inpName ? inpName.value.trim() : '';
          renderAvatarPreview(nameVal, currentAvatarDataUrl);
          inpPhoto.value = '';
        }).catch(function (err) {
          if (window.VerdeToast) window.VerdeToast.error(err.message || 'Could not process image.');
        });
      });
    }
    if (btnRemove) {
      btnRemove.addEventListener('click', function () {
        dirtyFields = true;
        currentAvatarDataUrl = '';
        const nameVal = inpName ? inpName.value.trim() : '';
        renderAvatarPreview(nameVal, '');
      });
    }
    if (btnSave) {
      btnSave.addEventListener('click', saveProfileChanges);
    }

    window.addEventListener('verde:supabase-ready', function () { populateProfileForm(false); });
    window.addEventListener('verde:employees-updated', function () { populateProfileForm(false); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProfilePage);
  } else {
    initProfilePage();
  }
})();
