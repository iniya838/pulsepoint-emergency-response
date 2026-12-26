const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

class ElementStub {
  constructor() {
    this.dataset = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.style = {};
    this.hidden = false;
    this.value = '';
    this.innerHTML = '';
    this.textContent = '';
  }
  addEventListener() {}
  append() {}
  remove() {}
}

function loadApp(savedState = null) {
  const elements = new Map();
  const listeners = new Map();
  let storedOutput = null;
  const document = {
    body: new ElementStub(),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new ElementStub());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    createElement() { return new ElementStub(); }
  };
  const context = {
    document,
    window: { scrollTo() {} },
    localStorage: { getItem() { return savedState ? JSON.stringify(savedState) : null; }, setItem(key,value) { storedOutput=value; } },
    console,
    structuredClone,
    Date,
    Intl,
    Math,
    Set,
    Map,
    Array,
    Number,
    String,
    Object,
    JSON,
    confirm() { return true; },
    alert() {},
    prompt() { return null; },
    setTimeout() { return 0; }
  };
  vm.createContext(context);
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'app.js'), 'utf8');
  vm.runInContext(source, context, { filename: 'app.js' });
  return { context, getStoredOutput(){return storedOutput;}, dispatch(type, event) { for (const listener of listeners.get(type) || []) listener(event); } };
}

test('doctor directory has diverse profiles, real status groups, and per-doctor queue counts', () => {
  const { context } = loadApp();
  const doctors = vm.runInContext('state.doctors', context);
  const required = ['id', 'name', 'qualifications', 'experience', 'department', 'specialty', 'fee', 'schedule', 'status', 'opActive', 'availability', 'rating'];

  assert.ok(doctors.length >= 18, `expected at least 18 doctors; got ${doctors.length}`);
  assert.equal(new Set(doctors.map(doctor => doctor.id)).size, doctors.length, 'doctor IDs must be unique');
  for (const doctor of doctors) {
    for (const key of required) assert.ok(doctor[key] !== undefined && doctor[key] !== '', `${doctor.id} is missing ${key}`);
  }
  for (const status of ['Available', 'In OP', 'In Consultation', 'On Break']) {
    assert.ok(doctors.some(doctor => doctor.status === status), `expected a doctor with status ${status}`);
  }

  const html = vm.runInContext('renderDoctors()', context);
  for (const label of ['Qualifications', 'Experience', 'Consultation fee', 'Rating', 'Queue']) {
    assert.ok(html.includes(label), `doctor cards should display ${label}`);
  }
  assert.ok(html.includes('In OP') && html.includes('In Consultation') && html.includes('On Break'));
  assert.ok((html.match(/class="doctor-card/g) || []).length >= 18, 'render every seeded doctor');
  for (const doctor of doctors) {
    assert.ok(vm.runInContext('state.appointments', context).some(appointment => appointment.doctorId === doctor.id), `${doctor.id} should have a sample appointment`);
  }
});

test('legacy browser patient and doctor state is replaced by API seed data', () => {
  const { context: seedContext } = loadApp();
  const saved = JSON.parse(vm.runInContext('JSON.stringify(initialState)', seedContext));
  saved.patients.push({id:'ER-CUSTOM',name:'Stale Browser Patient',age:99,status:'Waiting',severity:'Low',description:'old data',location:'old data',arrival:Date.now(),history:[]});
  saved.doctors = [{ id: 'DOC-205', name: 'Dr. Omar Khan', status: 'On Break', opActive: false }, { id: 'DOC-CUSTOM', name: 'Dr. Custom Example', status: 'Available', opActive: false }];
  saved.appointments = [];
  const { context } = loadApp(saved);
  const doctors = vm.runInContext('state.doctors', context);
  const omar = doctors.find(doctor => doctor.id === 'DOC-205');

  assert.equal(doctors.length, 18, 'use the approved doctor catalog, not stale local doctor records');
  assert.equal(omar.status, 'Available', 'doctor availability comes from the MongoDB API');
  assert.equal(doctors.some(doctor=>doctor.id==='DOC-CUSTOM'),false);
  assert.ok(vm.runInContext('state.appointments.length', context) >= 18, 'the dashboard keeps its fictional sample appointment view');
  assert.equal(vm.runInContext('state.patients.some(patient=>patient.id===\'ER-CUSTOM\')', context),false);
});

test('local persistence stores only emergency resource demo state, not patient or doctor records',()=>{
  const {context,getStoredOutput}=loadApp();vm.runInContext('save()',context);const saved=JSON.parse(getStoredOutput());
  assert.deepEqual(Object.keys(saved).sort(),['ambulances','hospitals','nextId']);
});

test('patient selector can switch between assigned and unassigned patients and keeps the doctor directory visible', () => {
  const { context, dispatch } = loadApp();
  vm.runInContext("currentRole='patient'; currentPage='patientPortal'; render()", context);

  const patients = vm.runInContext('state.patients.map(patient => ({ id: patient.id, name: patient.name }))', context);
  for (const { id: patientId, name } of patients) {
    dispatch('change', { target: { id: 'patientIdentity', value: patientId } });
    const html = context.document.getElementById('pageContent').innerHTML;
    assert.match(html, new RegExp(`Welcome, ${name.split(' ')[0]}`));
    assert.match(html, new RegExp(`value="${patientId}" selected`));
    for (const status of ['In OP', 'In Consultation', 'On Break', 'Available']) assert.ok(html.includes(status), `doctor availability ${status} should remain visible`);
  }
});
