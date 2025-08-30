import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ---------------- FIREBASE CONFIG ----------------
const firebaseConfig = {
  apiKey: "AIzaSyADjA-L6UbjZ729MKFbYrVx_kGVL4zQHDY",
  authDomain: "thesis-4f343.firebaseapp.com",
  projectId: "thesis-4f343",
  storageBucket: "thesis-4f343.appspot.com",
  messagingSenderId: "15257522505",
  appId: "1:15257522505:web:91aa120c7e9e5e05378a98"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
auth.useDeviceLanguage();

// ---------------- DOM REFERENCES ----------------
const loginBtn = document.getElementById('loginBtn');
const signupBtn = document.getElementById('signupBtn');
const parentLinkModal = document.getElementById('parentLinkModal');
const closeParentLinkModal = document.getElementById('closeParentLinkModal');
const addChildLinkBtn = document.getElementById('addChildLinkBtn');
const submitChildLinksBtn = document.getElementById('submitChildLinksBtn');
const childLinkInputs = document.getElementById('childLinkInputs');
const adminModal = document.getElementById('adminModal');
const closeAdminModal = document.getElementById('closeAdminModal');
const adminLoginForm = document.getElementById('adminLoginForm');
const adminLoginError = document.getElementById('adminLoginError');

// Defensive: some elements may not exist in all pages
if(loginBtn) loginBtn.addEventListener('click', () => showLoginTypeModal());
if(signupBtn) signupBtn.addEventListener('click', () => handleAuth('signupParent'));

// ---------------- HELPERS ----------------
function showNotif(msg, duration = 2000){
  const notifArea = document.getElementById('notifArea');
  if(!notifArea) return console.warn('notifArea not found');
  notifArea.innerText = msg;
  notifArea.className = 'notif';
  notifArea.style.display = 'block';
  setTimeout(() => notifArea.style.display = 'none', duration);
}

// ---------------- LOGIN TYPE MODAL ----------------
function showLoginTypeModal(){
  let modal = document.getElementById('loginTypeModal');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'loginTypeModal';
    modal.innerHTML = `
      <div id="loginTypeModalContent" class="modal-content">
        <button id="closeLoginTypeModal" class="modal-close">&times;</button>
        <h2>Login as:</h2>
        <button id="loginAsTeacherBtn" class="modal-btn"><i class="fas fa-chalkboard-teacher"></i> Teacher</button>
        <button id="loginAsParentBtn" class="modal-btn"><i class="fas fa-user"></i> Parent</button>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('closeLoginTypeModal').onclick = () => modal.classList.remove('active');
    document.getElementById('loginAsTeacherBtn').onclick = () => { modal.classList.remove('active'); handleAuth('loginTeacher'); };
    document.getElementById('loginAsParentBtn').onclick = () => { modal.classList.remove('active'); handleAuth('loginParent'); };
  }
  modal.classList.add('active');
}

// ---------------- AUTH LOGIC ----------------
async function handleAuth(action){
  try {
    const result = await signInWithPopup(auth, provider);
    const user = result.user;
    const uid = user.uid;
    const userRef = doc(db, "users", uid);
    const userSnap = await getDoc(userRef);

    if(action === 'signupParent'){
      if(!userSnap.exists()){
        await setDoc(userRef, { email: user.email, role: "parent", approved: false });
        showNotif("Signup request submitted. Wait for admin approval.");
        await signOut(auth);
        // Show parent link modal after signup (for demo convenience)
        setTimeout(()=>{
          showParentLinkModal(uid);
        }, 1200);
      } else {
        showNotif("Account already exists. Please login.");
        await signOut(auth);
      }
      return;
    }

    // LOGIN LOGIC
    if(action === 'loginTeacher'){
      if(userSnap.exists()){
        const data = userSnap.data();
        if(data.role !== "teacher"){
          showNotif("No teacher account found for this email.");
          await signOut(auth);
          return;
        }
        if(!data.approved){
          showNotif("Teacher account pending admin approval.");
          await signOut(auth);
          return;
        }
        renderDashboard(user, data.role, data.section, data.childIds || null);
      } else {
        showNotif("No teacher account found. Only admin can add teachers.");
        await signOut(auth);
      }
    }
    else if(action === 'loginParent'){
      if(userSnap.exists()){
        const data = userSnap.data();
        if(data.role !== "parent"){
          showNotif("No parent account found for this email.");
          await signOut(auth);
          return;
        }
        if(!data.approved){
          showNotif("Parent account pending admin approval.");
          await signOut(auth);
          return;
        }
        renderDashboard(user, data.role, data.section, data.childIds || null);
      } else {
        showNotif("No parent account found. Please signup first.");
        await signOut(auth);
      }
    }
    else if(action === 'login'){
      // Legacy admin/helper
      if(userSnap.exists()){
        const data = userSnap.data();
        if((data.role === "parent" || data.role === "teacher") && !data.approved){
          showNotif("Account pending admin approval.");
          await signOut(auth);
          return;
        }
        renderDashboard(user, data.role, data.section, data.childIds || null);
      } else {
        showNotif("No account found. Please signup first.");
        await signOut(auth);
      }
    }
  } catch(err){
    let msg = "Authentication failed: " + (err?.message || "Unknown error");
    showNotif(msg);
  }
}

// ---------------- RENDER DASHBOARD ----------------
function renderDashboard(user, role, section = null, childIds = null){
  // Normalize role string for comparisons
  const roleKey = (role || '').toString();
  const homeEl = document.getElementById('home');
  const dashEl = document.getElementById('dashboard');
  if(homeEl) homeEl.style.display = 'none';
  if(dashEl) dashEl.style.display = 'block';
  const title = document.getElementById('dashboardTitle');
  if(title) title.innerText = (roleKey.toUpperCase ? roleKey.toUpperCase() : roleKey) + " Dashboard";
  const content = document.getElementById('dashboardContent');
  if(content) content.innerHTML = '';

  if(roleKey === 'ADMIN' || roleKey === 'admin'){
    renderAdminDashboard();
  } else if(roleKey.toLowerCase() === 'teacher'){
    renderTeacherDashboard(user, section);
  } else if(roleKey.toLowerCase() === 'parent'){
    renderParentDashboard(user, childIds);
  } else {
    showNotif('Unknown role. Contact admin.');
  }
}

// ---------------- ADMIN DASHBOARD ----------------
function renderAdminDashboard(){
  const content = document.getElementById('dashboardContent');
  if(!content) return;
  content.innerHTML = `
    <div class="card">
      <div style="font-size:1.3rem; font-weight:600; color:#82b2ff;">Welcome, Admin!</div>
      <div style="margin-top:.9rem; font-size:.99rem;">
        <b>Admin Features:</b>
        <ul style="margin-top:.4rem; margin-left:1rem; text-align:left;">
          <li><b>Approve Teachers/Parents</b> - Approve requests for teacher/parent accounts</li>
          <li><b>Manage Teachers</b> - View/delete teacher accounts and sections</li>
          <li><b>Seed Demo Data</b> - Instantly create demo students, sections, and scores</li>
          <li><b>View All Sections & Students</b> - See all sections, students, and scores</li>
          <li><b>Parent Account Management</b> - See parent-linked students</li>
        </ul>
      </div>
      <div style="margin-top:1.1rem;">
        <button class="add-btn" id="approveUsersBtn">Approve Users</button>
        <button class="add-btn" id="viewTeachersBtn">Manage Teachers</button>
        <button class="add-btn" id="seedDemoBtn">Seed Demo Data</button>
        <button class="add-btn" id="viewSectionsBtn">View Sections & Students</button>
        <button class="add-btn" id="viewParentsBtn">Parent Management</button>
      </div>
      <div id="adminToolArea" style="margin-top:1.3rem;"></div>
    </div>
  `;

  // wire buttons
  document.getElementById('approveUsersBtn').onclick = async ()=>{
    const usersSnap = await getDocs(collection(db, "users"));
    let html = `<div class="card"><b>Approve Teachers/Parents</b><ul>`;
    usersSnap.forEach(docSnap=>{
      const d = docSnap.data();
      if((d.role === "parent" || d.role === "teacher") && !d.approved){
        html += `<li>${d.email} (${d.role}) <button class="add-btn approve-btn" data-id="${docSnap.id}">Approve</button></li>`;
      }
    });
    html += "</ul></div>";
    document.getElementById('adminToolArea').innerHTML = html;
    document.querySelectorAll('.approve-btn').forEach(btn=>{
      btn.onclick = async ()=>{
        const uid = btn.getAttribute('data-id');
        let userDoc = doc(db, "users", uid);
        await updateDoc(userDoc, { approved: true });
        showNotif("User approved!");
        btn.disabled = true;
        btn.style.opacity = "0.5";
      };
    });
  };

  document.getElementById('viewTeachersBtn').onclick = async ()=>{
    const usersSnap = await getDocs(collection(db, "users"));
    let html = `<div class="card"><b>Teachers</b><ul>`;
    usersSnap.forEach(docSnap=>{
      const d = docSnap.data();
      if(d.role === "teacher") {
        html += `<li>${d.email} - Section: ${d.section || 'N/A'} ${d.approved? '(Approved)': '(Pending)'}</li>`;
      }
    });
    html += '</ul></div>';
    document.getElementById('adminToolArea').innerHTML = html;
  };

  document.getElementById('seedDemoBtn').onclick = async ()=>{
    const sectionRef = doc(db, "sections", "Demo Section");
    await setDoc(sectionRef, {
      teacherId: "demoTeacher",
      teacherEmail: "demo@school.edu",
      students: [
        {id: btoa("Juan Dela Cruz"), name: "Juan Dela Cruz", scores: {"Quiz #1": 15, "Long Test": 30}},
        {id: btoa("Maria Santos"), name: "Maria Santos", scores: {"Quiz #1": 18, "Long Test": 27}},
      ],
      tables: [],
      writtenWorks: [
        {title: "Quiz #1", maxScore: 20},
        {title: "Long Test", maxScore: 35},
      ]
    });
    showNotif("Demo data seeded!");
  };

  document.getElementById('viewSectionsBtn').onclick = async ()=>{
    const sectionsSnap = await getDocs(collection(db, "sections"));
    let html = `<div class="card"><b>All Sections & Students</b><ul>`;
    sectionsSnap.forEach(docSnap=>{
      const d = docSnap.data();
      html += `<li><b>Section:</b> ${docSnap.id} (Teacher: ${d.teacherEmail})<ul>`;
      (d.students || []).forEach(stu=>{
        html += `<li>${stu.name} - Scores: ${JSON.stringify(stu.scores || {})}</li>`;
      });
      html += `</ul></li>`;
    });
    html += `</ul></div>`;
    document.getElementById('adminToolArea').innerHTML = html;
  };

  document.getElementById('viewParentsBtn').onclick = async ()=>{
    const usersSnap = await getDocs(collection(db, "users"));
    let html = `<div class="card"><b>Parent Accounts</b><ul>`;
    usersSnap.forEach(docSnap=>{
      const d = docSnap.data();
      if(d.role === "parent"){
        html += `<li>${d.email} ${d.approved? '(Approved)':'(Pending Approval)'} - Linked: ${JSON.stringify(d.childIds || [])}</li>`;
      }
    });
    html += '</ul></div>';
    document.getElementById('adminToolArea').innerHTML = html;
  };
}

// ---------------- TEACHER DASHBOARD ----------------
async function renderTeacherDashboard(user, section){
  const content = document.getElementById('dashboardContent');
  if(!content) return;
  content.innerHTML = `<div class="card section-card" id="sectionCard"></div>`;
  const sectionRef = doc(db, "sections", section || user?.uid || 'section-' + (user?.uid || 'unknown'));
  let sectionSnap = await getDoc(sectionRef);
  if(!sectionSnap.exists()){
    await setDoc(sectionRef, { teacherId: user.uid, teacherEmail: user.email, students: [], tables: [] });
    sectionSnap = await getDoc(sectionRef);
  }
  const sectionData = sectionSnap.data();
  const secCard = document.getElementById('sectionCard');
  secCard.innerHTML = `
    <div class="section-title"><b>Section:</b> ${section || sectionSnap.id}</div>
    <div class="list-label">Learners</div>
    <div class="student-list" id="studentList"></div>
    <button class="add-btn" id="addStudentBtn" title="Add Learner"><i class="fas fa-plus"></i></button>
    <hr style="margin:20px 0; border:none; border-top:1px solid #607d8b;">
    <div class="list-label">Assessment Tables</div>
    <div id="tableList"></div>
    <button class="add-btn" id="addTableBtn" title="Add Table"><i class="fas fa-plus"></i></button>
  `;

  renderStudentList(sectionData.students || []);
  renderTables(sectionData.tables || [], sectionData.students || []);

  document.getElementById('addStudentBtn').onclick = async ()=>{
    let name = '';
    while(!name || name.length < 2){
      name = prompt("Enter learner's full name:");
      if(name === null) return;
    }
    let students = sectionData.students || [];
    if(students.find(s=>s.name.toLowerCase() === name.toLowerCase())){ showNotif('Learner already exists.'); return; }
    students.push({ id: btoa(name), name, scores: {} });
    await updateDoc(sectionRef, { students });
    sectionData.students = students;
    showNotif('Learner added!');
    renderStudentList(students);
    renderTables(sectionData.tables || [], students);
  };

  document.getElementById('addTableBtn').onclick = async ()=>{
    let tableName = '';
    while(!tableName || tableName.length < 2){
      tableName = prompt("Enter Table Category (e.g. 'Written Works', 'Performance Tasks', 'Exams'):");
      if(tableName === null) return;
    }
    let tables = sectionData.tables || [];
    if(tables.find(t=>t.name.toLowerCase() === tableName.toLowerCase())){ showNotif('Table already exists.'); return; }
    tables.push({ name: tableName, items: [] });
    await updateDoc(sectionRef, { tables });
    sectionData.tables = tables;
    showNotif('Table added!');
    renderTables(tables, sectionData.students || []);
  };

  function renderTables(tables, students){
    const container = document.getElementById('tableList');
    if(!tables.length){ container.innerHTML = '<div style="color:#bdbdbd; margin:10px 0;">No tables yet.</div>'; return; }
    container.innerHTML = '';
    tables.forEach((table, tIdx)=>{
      let html = `<div class="card" style="margin-bottom:10px;"><div><b>${table.name}</b> <button class="add-btn" id="addItemBtn_${tIdx}" style="margin-left:10px;">Add Assessment</button></div>`;
      if(!table.items || !table.items.length){ html += '<div style="color:#bdbdbd; margin:10px 0;">No assessments yet.</div>'; }
      else {
        table.items.forEach((item, iIdx)=>{
          html += `<div style="margin-top:8px;"><div style="font-weight:600;color:#82b2ff;">${item.type}: ${item.title} <span style="color:#a5d6a7;">(Max: ${item.maxScore})</span></div>`;
          students.forEach((student, sIdx)=>{
            const score = student.scores && student.scores[item.title] !== undefined ? student.scores[item.title] : '';
            html += `<div class="input-row" style="align-items:center;"><a href="#student-${student.id}" style="min-width:110px;color:#4666E5;">${student.name}</a><input type="number" min="0" max="${item.maxScore}" value="${score}" id="score_${tIdx}_${iIdx}_${sIdx}" /><button class="add-btn" id="saveScore_${tIdx}_${iIdx}_${sIdx}" style="width:29px;height:29px;font-size:0.95rem;">Save</button></div>`;
          });
          html += `</div>`;
        });
      }
      html += `</div>`;
      container.innerHTML += html;
    });

    // wire add item buttons and save buttons
    tables.forEach((table, tIdx)=>{
      const addItemBtn = document.getElementById(`addItemBtn_${tIdx}`);
      if(addItemBtn) addItemBtn.onclick = async ()=>{
        let itemType = '';
        while(!itemType || itemType.length < 2){ itemType = prompt("Enter Assessment Type (e.g. 'Quiz', 'Essay'):"); if(itemType === null) return; }
        let itemTitle = '';
        while(!itemTitle || itemTitle.length < 2){ itemTitle = prompt("Enter Assessment Title (e.g. 'Quiz #1'):"); if(itemTitle === null) return; }
        let maxScore = '';
        while(!maxScore || isNaN(parseInt(maxScore,10)) || parseInt(maxScore,10) < 1){ maxScore = prompt("Enter Max Score for this Assessment:"); if(maxScore === null) return; }
        maxScore = parseInt(maxScore,10);
        let tablesUpd = sectionData.tables || [];
        tablesUpd[tIdx].items = tablesUpd[tIdx].items || [];
        tablesUpd[tIdx].items.push({ type: itemType, title: itemTitle, maxScore });
        await updateDoc(sectionRef, { tables: tablesUpd });
        sectionData.tables = tablesUpd;
        showNotif('Assessment added!');
        renderTables(tablesUpd, sectionData.students || []);
      };

      (table.items || []).forEach((item, iIdx)=>{
        (sectionData.students || []).forEach((student, sIdx)=>{
          const saveBtn = document.getElementById(`saveScore_${tIdx}_${iIdx}_${sIdx}`);
          const scoreInput = document.getElementById(`score_${tIdx}_${iIdx}_${sIdx}`);
          if(saveBtn && scoreInput){
            saveBtn.onclick = async ()=>{
              const val = parseInt(scoreInput.value,10);
              if(isNaN(val) || val < 0 || val > item.maxScore){ showNotif('Invalid score.'); return; }
              const studentsUpd = [...(sectionData.students || [])];
              studentsUpd[sIdx].scores = studentsUpd[sIdx].scores || {};
              studentsUpd[sIdx].scores[item.title] = val;
              await updateDoc(sectionRef, { students: studentsUpd });
              sectionData.students = studentsUpd;
              showNotif('Score saved for ' + studentsUpd[sIdx].name);
              renderStudentList(studentsUpd);
              renderTables(sectionData.tables || [], studentsUpd);
            };
          }
        });
      });
    });
  }

  function renderStudentList(students){
    const list = document.getElementById('studentList');
    if(!students || !students.length){ list.innerHTML = '<div style="color:#bdbdbd;">No learners yet.</div>'; return; }
    list.innerHTML = '';
    students.forEach((student)=>{
      let totalScore = 0; let count = 0;
      if(student.scores){ Object.values(student.scores).forEach(v=>{ totalScore += Number(v) || 0; count++; }); }
      list.innerHTML += `<div class="student-item"><a href="#student-${student.id}">${student.name}</a><span class="score-box">${count? `Total: ${totalScore}` : '-'}</span></div>`;
    });
  }
}

// ---------------- PARENT DASHBOARD ----------------
async function renderParentDashboard(user, childIds){
  const content = document.getElementById('dashboardContent');
  if(!content) return;
  content.innerHTML = `<div class="card"><b>Parent Dashboard</b><div id="parentArea"></div></div>`;
  const parentArea = document.getElementById('parentArea');
  const usersSnap = await getDocs(collection(db, 'sections'));

  if(!childIds || !childIds.length){
    parentArea.innerHTML = `<div>No linked children. Use the link modal to add child codes.</div>`;
    return;
  }

  let found = false;
  for(const code of childIds){
    const sectionsSnap = await getDocs(collection(db, 'sections'));
    sectionsSnap.forEach(secDoc=>{
      const sec = secDoc.data();
      (sec.students || []).forEach(stu=>{
        if(stu.id === code || stu.id === btoa(code) || stu.id === code.trim()){
          found = true;
          const studentCard = document.createElement('div');
          studentCard.className = 'card';
          studentCard.innerHTML = `<b>${stu.name}</b><div>Scores: ${JSON.stringify(stu.scores || {})}</div>`;
          parentArea.appendChild(studentCard);
        }
      });
    });
  }
  if(!found) parentArea.innerHTML = `<div class="card">No grades found for your children.</div>`;
}

// ---------------- PARENT LINK MODAL ----------------
function showParentLinkModal(uid){
  if(!parentLinkModal) return;
  parentLinkModal.classList.add('active');
  childLinkInputs.innerHTML = '<div class="child-link-row"><input type="text" class="childLinkInput" placeholder="Paste code here..." /></div>';
}
if(closeParentLinkModal) closeParentLinkModal.onclick = () => parentLinkModal.classList.remove('active');
if(addChildLinkBtn) addChildLinkBtn.onclick = () => {
  const row = document.createElement('div'); row.className = 'child-link-row'; row.innerHTML = '<input type="text" class="childLinkInput" placeholder="Paste code here..." />'; childLinkInputs.appendChild(row);
};
if(submitChildLinksBtn) submitChildLinksBtn.onclick = async ()=>{
  const inputs = Array.from(document.getElementsByClassName('childLinkInput'));
  const codes = inputs.map(inp=>inp.value.trim()).filter(v=>v.length>0);
  if(codes.length === 0){ showNotif('Please enter at least one code.'); return; }
  const user = auth.currentUser;
  const uid = user ? user.uid : null;
  if(!uid){ showNotif('User not found.'); return; }
  await updateDoc(doc(db, 'users', uid), { childIds: codes });
  showNotif('Children linked!');
  parentLinkModal.classList.remove('active');
};

// ---------------- ADMIN MODAL ----------------
if(closeAdminModal) closeAdminModal.addEventListener('click', ()=>{ adminModal.classList.remove('active'); if(adminLoginError) adminLoginError.innerText = ''; });
if(adminLoginForm) adminLoginForm.onsubmit = function(e){
  e.preventDefault();
  if(!adminLoginError) return;
  adminLoginError.innerText = '';
  const username = document.getElementById('adminUsername')?.value.trim();
  const password = document.getElementById('adminPassword')?.value;
  if(username === 'ADMIN' && password === 'THEPASSWORDOFTHISACCOUNTISADMIN'){
    adminModal.classList.remove('active');
    showNotif('Admin login successful!');
    renderDashboard({email:'admin@school.edu'}, 'ADMIN');
  } else {
    adminLoginError.innerText = 'Invalid credentials. Please try again.';
  }
};

function showAdminIfRoute(){
  try{
    const urlParams = new URLSearchParams(window.location.search);
    if(urlParams.get('admin') === 'true'){
      if(adminModal) adminModal.classList.add('active');
      const mainHud = document.getElementById('mainHudBoxes');
      if(mainHud) mainHud.style.display = 'none';
    }
  }catch(e){/* ignore */}
}
showAdminIfRoute();

// ---------------- AUTH STATE & LOGOUT ----------------
onAuthStateChanged(auth, (user)=>{
  if(user){
    // optionally maintain UI state here
    console.log('User signed in:', user.email);
  } else {
    console.log('Signed out');
  }
});

function logout(){
  signOut(auth).then(()=>{
    const dash = document.getElementById('dashboard');
    const home = document.getElementById('home');
    if(dash) dash.style.display = 'none';
    if(home) home.style.display = 'block';
    window.location.reload();
  }).catch(err=>{
    showNotif('Logout failed');
  });
}

// expose logout to global (so inline onclick can call it)
window.appLogout = logout;

// ---------------- END ----------------
