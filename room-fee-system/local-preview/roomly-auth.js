/* The preview uses Supabase Auth for members and a separate local demo session. */
(() => {
  const sessionKey = 'roomly-preview-account-session-v1';
  const supabaseClient = window.supabase?.createClient(
    'https://rhwxifmdsmxvcjvbfobj.supabase.co',
    'sb_publishable_Pf7XIUGQGg1bNEKnFDdxpg_-X04vZis',
    { auth: { persistSession: true, autoRefreshToken: true } }
  );
  const auth = supabaseClient?.auth;
  const roles = new Set(['internal','external']);
  const page = document.querySelector('#roomlyAuth');
  const login = document.querySelector('#roomlyLogin');
  const register = document.querySelector('#roomlyRegister');
  const feedback = document.querySelector('#roomlyAuthFeedback');
  const loginTab = document.querySelector('#roomlyLoginTab');
  const registerTab = document.querySelector('#roomlyRegisterTab');
  const nameBadge = document.querySelector('#roomlyAccountName');
  const logout = document.querySelector('#roomlyLogout');
  let active = null;

  function requireAuth() {
    if (!auth) throw new Error('เชื่อมต่อระบบบัญชีไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วเปิดหน้าใหม่');
    return auth;
  }

  window.roomlyLoadBookingContact = async ownerId => {
    if (active?.role !== 'admin' || !supabaseClient) throw new Error('กรุณาเข้าสู่ระบบด้วยบัญชีแอดมิน');
    const {data,error} = await supabaseClient.rpc('roomly_booking_contact',{
      owner_id:ownerId
    });
    if (error?.code === 'PGRST202') throw new Error('ต้องรันไฟล์ roomly-booking-contact.sql ใน Supabase ก่อน');
    if (error) throw new Error('ไม่สามารถเปิดข้อมูลผู้ประสานงานจาก Supabase ได้');
    if (data?.length > 1) throw new Error('พบมากกว่าหนึ่งบัญชีที่ใช้อีเมลนี้');
    if (!data?.length) return null;
    const m = data[0];
    return {
      loginEmail:m.login_email,
      fullName:m.full_name || '',
      position:m.position || '',
      affiliation:m.affiliation || '',
      phone:m.phone || '',
      email:m.email || '',
      customerType:m.requester_type || ''
    };
  };

  function accountFromUser(user) {
    const metadata = user.user_metadata || {};
    const profile = metadata.roomly_profile;
    const savedType = profile?.requesterType || metadata.requester_type;
    const requesterType = roles.has(savedType) ? savedType : 'external';
    const assigned = user.app_metadata?.roomly_role;
    const role = ['internal','external','admin','finance','executive'].includes(assigned) ? assigned : requesterType;
    return {
      id: user.id,
      email: user.email,
      name: profile?.fullName || metadata.display_name || user.email,
      role,
      requesterType,
      profile
    };
  }

  function checkAuthError(error) {
    if (!error) return;
    const messages = {
      invalid_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
      email_not_confirmed: 'กรุณาเปิดอีเมลและกดยืนยันบัญชีก่อนเข้าสู่ระบบ',
      email_address_not_authorized: 'ระบบยังส่งอีเมลยืนยันไปยังอีเมลนี้ไม่ได้ กรุณาติดต่อผู้ดูแล Roomly',
      email_address_invalid: 'กรุณาใช้อีเมลที่รับข้อความยืนยันได้',
      over_email_send_rate_limit: 'ส่งอีเมลยืนยันครบจำนวนที่กำหนดแล้ว กรุณาลองอีกครั้งภายหลัง',
      weak_password: 'กรุณาตั้งรหัสผ่านใหม่ที่เดายากขึ้น',
      user_already_exists: 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ'
    };
    throw new Error(messages[error.code] || 'ติดต่อระบบบัญชีไม่สำเร็จ กรุณาลองอีกครั้ง');
  }

  function showFeedback(message = '', error = false) {
    feedback.textContent = message;
    feedback.hidden = !message;
    feedback.classList.toggle('error',error);
  }

  function setMode(mode) {
    const signingIn = mode === 'login';
    login.hidden = !signingIn;
    register.hidden = signingIn;
    loginTab.setAttribute('aria-pressed',String(signingIn));
    registerTab.setAttribute('aria-pressed',String(!signingIn));
    document.querySelector('#roomlyAuthTitle').textContent = signingIn ? 'เข้าสู่ระบบ Roomly' : 'สมัครสมาชิก Roomly';
    document.querySelector('#roomlyAuthDescription').textContent = signingIn
      ? 'กรอกอีเมลและรหัสผ่านเพื่อเริ่มจองห้อง' : 'สร้างบัญชีเพื่อส่งคำขอและติดตามการจองของคุณ';
    showFeedback();
  }

  const coordinatorDialog = document.querySelector('#roomlyCoordinatorDialog');
  const coordinatorForm = document.querySelector('#roomlyCoordinatorForm');
  const coordinatorFeedback = document.querySelector('#roomlyCoordinatorFeedback');

  function showCoordinatorFeedback(message = '', error = true) {
    coordinatorFeedback.textContent = message;
    coordinatorFeedback.hidden = !message;
    coordinatorFeedback.classList.toggle('error',error);
  }

  const profileButton = document.querySelector('#roomlyProfileButton');
  const profileIcon = document.querySelector('#roomlyProfileIcon');
  const profileEdit = document.querySelector('#roomlyProfileEdit');
  const profileCancel = document.querySelector('#roomlyProfileCancel');
  const profileClose = document.querySelector('#roomlyProfileClose');
  const profileSave = coordinatorForm.querySelector('[type="submit"]');
  const manageRoles = document.querySelector('#roomlyManageRoles');
  const memberDialog = document.querySelector('#roomlyMemberRolesDialog');
  const memberSearch = document.querySelector('#roomlyMemberSearch');
  const memberRows = document.querySelector('#roomlyMemberRoleRows');
  const memberStatus = document.querySelector('#roomlyMemberRoleStatus');
  const prevMembers = document.querySelector('#roomlyMembersPrev');
  const nextMembers = document.querySelector('#roomlyMembersNext');
  const roleChoices = new Map([
    ['requester','ตามประเภทที่สมัคร'], ['internal','บุคคลภายในมหาวิทยาลัย'], ['external','บุคคลภายนอก'],
    ['admin','แอดมิน'], ['finance','ฝ่ายการเงิน'], ['executive','ผู้บริหาร']
  ]);
  const membersPerPage = 25;
  let memberOffset = 0;
  let memberQuery = '';
  let memberSearchRequest = 0;

  function showMemberStatus(message = '', error = false) {
    memberStatus.textContent = message;
    memberStatus.hidden = !message;
    memberStatus.classList.toggle('error',error);
  }

  function memberError(error) {
    if (error?.code === '42501') return 'บัญชีนี้ไม่มีสิทธิ์จัดการยศผู้ใช้แล้ว';
    if (error?.code === '40001') return 'ยศของผู้ใช้นี้เปลี่ยนไปแล้ว กรุณาค้นหาอีกครั้ง';
    if (error?.code === 'PGRST202') return 'ยังไม่ได้ติดตั้งคำสั่งจัดการยศใน Supabase';
    return 'ติดต่อระบบจัดการยศไม่ได้ กรุณาลองอีกครั้ง';
  }

  function memberRoleRow(item) {
    const row = document.createElement('article');
    row.className = 'roomly-member-row';
    const identity = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = item.display_name;
    const email = document.createElement('small');
    email.textContent = item.login_email;
    identity.append(name,email);

    const select = document.createElement('select');
    select.setAttribute('aria-label','ยศของ ' + item.display_name);
    for (const [role,label] of roleChoices) select.add(new Option(label,role));
    let savedRole = item.role;
    select.value = savedRole;
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'roomly-auth-submit';
    save.textContent = 'บันทึก';
    save.setAttribute('aria-label','บันทึกยศของ ' + item.display_name);
    save.disabled = true;
    select.onchange = () => { save.disabled = select.value === savedRole; };
    save.onclick = async () => {
      const chosen = select.value;
      if (active?.role !== 'admin' || chosen === savedRole || !roleChoices.has(chosen)) return;
      select.disabled = true;
      save.disabled = true;
      showMemberStatus('กำลังบันทึกยศ…');
      try {
        const {data,error} = await supabaseClient.rpc('roomly_save_member_role',{
          target_user_id:item.user_id, expected_role:savedRole, new_role:chosen
        });
        if (error) throw error;
        savedRole = data;
        select.value = savedRole;
        if (memberDialog.open && row.isConnected) showMemberStatus('บันทึกยศของ ' + item.display_name + ' เป็น ' + roleChoices.get(savedRole) + ' แล้ว');
      } catch (error) {
        if (memberDialog.open && row.isConnected) showMemberStatus(memberError(error),true);
      } finally {
        select.disabled = false;
        save.disabled = select.value === savedRole;
      }
    };
    row.append(identity,select,save);
    return row;
  }

  async function searchMembers() {
    if (active?.role !== 'admin') return;
    const request = ++memberSearchRequest;
    memberRows.replaceChildren();
    nextMembers.hidden = prevMembers.hidden = true;
    showMemberStatus('กำลังค้นหาผู้ใช้…');
    try {
      const {data,error} = await supabaseClient.rpc('roomly_search_members',{search_text:memberQuery,page_offset:memberOffset});
      if (error) throw error;
      if (request !== memberSearchRequest || !memberDialog.open || active?.role !== 'admin') return;
      const entries = data || [];
      memberRows.replaceChildren(...entries.slice(0,membersPerPage).map(memberRoleRow));
      prevMembers.hidden = memberOffset === 0;
      nextMembers.hidden = entries.length <= membersPerPage;
      showMemberStatus(entries.length ? '' : 'ไม่พบผู้ใช้ตามที่ค้นหา');
    } catch (error) {
      if (request === memberSearchRequest && memberDialog.open) showMemberStatus(memberError(error),true);
    }
  }

  manageRoles.onclick = () => {
    if (active?.role !== 'admin') return;
    memberSearch.reset();
    memberOffset = 0;
    memberQuery = '';
    memberDialog.showModal();
    searchMembers();
  };
  memberSearch.onsubmit = event => {
    event.preventDefault();
    memberQuery = memberSearch.elements.query.value.trim();
    memberOffset = 0;
    searchMembers();
  };
  prevMembers.onclick = () => { memberOffset = Math.max(0,memberOffset-membersPerPage); searchMembers(); };
  nextMembers.onclick = () => { memberOffset += membersPerPage; searchMembers(); };
  document.querySelector('#roomlyMembersClose').onclick = () => memberDialog.close();
  memberDialog.addEventListener('close', () => {
    memberSearchRequest++;
    memberRows.replaceChildren();
    showMemberStatus();
  });

  let profileMode = 'onboarding';

  function updateAccountHeader() {
    const profile = active?.profile;
    const separatedName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
    const fallback = profile ? (active?.name || '').replace(/^(?:นางสาว|นาย|นาง|ดร\.)\s*/, '') : active?.name;
    const label = separatedName || fallback || '';
    nameBadge.textContent = label;
    profileIcon.textContent = Array.from(label)[0]?.toUpperCase() || '•';
    profileButton.title = label;
    profileButton.hidden = !active;
    document.querySelector('#roleAvatar').hidden = !!active;
    document.querySelector('#roleName').hidden = !!active;
    logout.hidden = false;
  }

  function setProfileMode(mode) {
    profileMode = mode;
    const viewing = mode === 'view';
    const onboarding = mode === 'onboarding';
    document.querySelector('#roomlyCoordinatorTitle').textContent = onboarding
      ? 'ข้อมูลผู้ประสานงาน' : mode === 'edit' ? 'แก้ไขข้อมูลโปรไฟล์' : 'โปรไฟล์ของฉัน';
    document.querySelector('#roomlyCoordinatorDescription').textContent = onboarding
      ? 'กรอกข้อมูลสำหรับติดต่อเรื่องการจองก่อนเริ่มใช้งานครั้งแรก'
      : viewing ? 'ข้อมูลผู้ประสานงานที่บันทึกไว้กับบัญชีของคุณ' : 'อัปเดตข้อมูลที่ใช้ติดต่อเรื่องการจอง';
    coordinatorForm.querySelectorAll('input').forEach(input => { input.readOnly = viewing; });
    coordinatorForm.elements.namePrefix.disabled = viewing;
    profileEdit.hidden = !viewing;
    manageRoles.hidden = !viewing || active?.role !== 'admin';
    profileCancel.hidden = mode !== 'edit';
    profileClose.hidden = !viewing;
    profileSave.hidden = viewing;
    profileSave.textContent = onboarding ? 'บันทึกและเริ่มใช้งาน' : 'บันทึกการแก้ไข';
    showCoordinatorFeedback();
  }

  function requestCoordinatorProfile(account, mode = 'onboarding') {
    coordinatorForm.reset();
    const profile = account.profile;
    const prefix = profile ? (account.name || '').match(/^(นางสาว|นาย|นาง|ดร\.)\s*/)?.[1] : '';
    const name = profile && prefix ? account.name.slice(prefix.length).trim() : (account.name || '').trim();
    const [given = '', ...family] = name.split(/\s+/);
    const values = {
      namePrefix: profile?.namePrefix || prefix || (profile ? 'ไม่ระบุ' : ''),
      firstName: profile?.firstName || given.slice(0,50),
      lastName: profile?.lastName || family.join(' ').slice(0,50),
      email: profile?.email || account.email || '',
      phone: profile?.phone || '',
      position: profile?.position || '',
      affiliation: profile?.affiliation || ''
    };
    for (const [field,value] of Object.entries(values)) coordinatorForm.elements[field].value = value;
    setProfileMode(mode);
    if (!coordinatorDialog.open) coordinatorDialog.showModal();
    if (mode === 'view') profileEdit.focus();
    else coordinatorForm.elements.namePrefix.focus();
  }

  profileButton.onclick = () => {
    if (active) requestCoordinatorProfile(active, active.profile?.completedAt ? 'view' : 'onboarding');
  };
  profileEdit.onclick = () => {
    setProfileMode('edit');
    coordinatorForm.elements.namePrefix.focus();
  };
  profileCancel.onclick = () => {
    if (!profileSave.disabled && active) requestCoordinatorProfile(active,'view');
  };
  profileClose.onclick = () => coordinatorDialog.close();
  coordinatorDialog.addEventListener('cancel', event => {
    if (profileMode === 'onboarding' || (profileMode === 'edit' && profileSave.disabled)) event.preventDefault();
  });
  document.querySelector('#roomlyCoordinatorLogout').onclick = () => logout.click();

  function openWorkspace(account) {
    active = account ? {...account} : null;
    window.roomlyAccount = active;
    if (active) {
      try { sessionStorage.removeItem(sessionKey); } catch {}
    }
    roleSelect.value = active?.role || 'internal';
    roleSelect.hidden = !!active;
    updateAccountHeader();
    logout.textContent = active ? 'ออกจากระบบ' : 'ออกจากโหมดทดลอง';
    page.hidden = true;
    document.body.classList.remove('roomly-signed-out');
    currentQuoteRecord = null;
    pendingBookingRequest = null;
    setView('booking','#rooms');
    updateRoleDisplay();
    if (account && !account.profile?.completedAt) requestCoordinatorProfile(account);
  }

  function submit(form,handler,notify = showFeedback) {
    const button = form.querySelector('[type=submit]');
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      notify();
      try {
        await handler(new FormData(form));
      } catch (error) {
        notify(error.name === 'QuotaExceededError' || error.name === 'SecurityError'
          ? 'เบราว์เซอร์ไม่สามารถบันทึกข้อมูลบัญชีได้' : error.message || 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง',true);
      } finally {
        button.disabled = false;
      }
    });
    button.disabled = false;
  }

  submit(coordinatorForm, async values => {
    if (profileMode === 'view') return;
    if (!active) throw new Error('กรุณาเข้าสู่ระบบใหม่');
    const value = key => String(values.get(key) || '').trim();
    const requesterType = active.requesterType;
    if (!roles.has(requesterType)) throw new Error('กรุณาเลือกประเภทผู้ขอใช้บริการ 1 ข้อ');
    const namePrefix = value('namePrefix');
    const firstName = value('firstName');
    const lastName = value('lastName');
    if (!['นาย','นาง','นางสาว','ดร.','ไม่ระบุ'].includes(namePrefix) || !firstName || !lastName) {
      throw new Error('กรุณาเลือกคำนำหน้าและกรอกชื่อกับนามสกุล');
    }
    const profile = {
      namePrefix,
      firstName,
      lastName,
      fullName: [namePrefix === 'ไม่ระบุ' ? '' : namePrefix, firstName, lastName].filter(Boolean).join(' '),
      position: value('position'),
      affiliation: value('affiliation'),
      phone: value('phone'),
      email: value('email'),
      requesterType
    };
    if (Object.values(profile).some(field => !field)) throw new Error('กรุณากรอกข้อมูลให้ครบทุกช่อง');
    if (!/\d/.test(profile.phone)) throw new Error('กรุณากรอกหมายเลขโทรศัพท์ที่ติดต่อได้');
    const accountId = active.id;
    const mode = profileMode;
    const { data, error } = await requireAuth().updateUser({ data: {
      roomly_signup: true,
      roomly_profile: { ...active.profile, ...profile, completedAt: active.profile?.completedAt || new Date().toISOString() }
    } });
    checkAuthError(error);
    if (active?.id !== accountId) return;
    const updated = accountFromUser(data.user);
    if (mode === 'onboarding') {
      coordinatorDialog.close();
      openWorkspace(updated);
    } else {
      active = updated;
      window.roomlyAccount = updated;
      updateAccountHeader();
      requestCoordinatorProfile(updated,'view');
      showCoordinatorFeedback('บันทึกข้อมูลโปรไฟล์แล้ว',false);
    }
  }, showCoordinatorFeedback);

  const emailText = values => String(values.get('email') || '').trim().toLowerCase();
  submit(register, async values => {
    const name = String(values.get('displayName') || '').trim();
    const email = emailText(values);
    const password = String(values.get('password') || '');
    const role = values.get('role');
    if (!name || !roles.has(role)) throw new Error('กรุณากรอกชื่อและเลือกประเภทผู้จอง');
    if (password.length < 8 || password !== values.get('confirmPassword')) throw new Error('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และกรอกให้ตรงกันทั้งสองช่อง');
    const options = { data: { roomly_signup: true, display_name: name, requester_type: role } };
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      options.emailRedirectTo = location.origin + location.pathname;
    }
    const { data, error } = await requireAuth().signUp({ email, password, options });
    checkAuthError(error);
    register.reset();
    if (data.session) {
      openWorkspace(accountFromUser(data.user));
      return;
    }
    setMode('login');
    document.querySelector('#roomlyLoginEmail').value = email;
    document.querySelector('#roomlyLoginPassword').focus();
    showFeedback('กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี หากมีบัญชีที่ยืนยันแล้ว ให้เข้าสู่ระบบได้เลย');
  });

  submit(login, async values => {
    const { data, error } = await requireAuth().signInWithPassword({
      email: emailText(values),
      password: String(values.get('password') || '')
    });
    checkAuthError(error);
    login.reset();
    openWorkspace(accountFromUser(data.user));
  });

  loginTab.onclick = () => setMode('login');
  registerTab.onclick = () => setMode('register');
  document.querySelectorAll('[data-show-password]').forEach(button => button.onclick = () => {
    const input = document.getElementById(button.dataset.showPassword);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'ซ่อน' : 'แสดง';
    button.setAttribute('aria-pressed',String(show));
  });
  document.querySelector('#roomlyDemoEnter').onclick = () => {
    try { sessionStorage.setItem(sessionKey,'demo'); } catch {}
    openWorkspace(null);
  };
  function closeWorkspace() {
    try { sessionStorage.removeItem(sessionKey); } catch {}
    window.roomlyAccount = null;
    active = null;
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    currentQuoteRecord = null;
    pendingBookingRequest = null;
    login.reset();
    register.reset();
    page.hidden = false;
    document.body.classList.add('roomly-signed-out');
    setMode('login');
    window.scrollTo(0,0);
    document.querySelector('#roomlyLoginEmail').focus();
  }

  logout.onclick = async () => {
    logout.disabled = true;
    try {
      if (active) {
        const { error } = await requireAuth().signOut({ scope: 'local' });
        checkAuthError(error);
      }
      closeWorkspace();
    } catch (error) {
      toast(error.message);
    } finally {
      logout.disabled = false;
    }
  };

  async function restoreWorkspace() {
    try {
      if (sessionStorage.getItem(sessionKey) === 'demo') {
        openWorkspace(null);
        return;
      }
    } catch {}
    if (!auth) return;
    const { data, error } = await auth.getSession();
    checkAuthError(error);
    if (!data.session || active || page.hidden) return;
    const result = await auth.getUser();
    checkAuthError(result.error);
    if (result.data.user && !active && !page.hidden) openWorkspace(accountFromUser(result.data.user));
  }

  auth?.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT' && active && !logout.disabled) closeWorkspace();
  });
  restoreWorkspace().catch(error => showFeedback(error.message, true));
})();
