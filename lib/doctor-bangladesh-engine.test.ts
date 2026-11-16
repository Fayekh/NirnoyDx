import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCTOR_BANGLADESH_CITIES,
  SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG,
  buildDoctorBangladeshHospitalsUrls,
  buildDoctorBangladeshSpecialtyUrls,
  normalizeDoctorBangladeshCitySlug,
  parseDoctorBangladeshHospitalsListHtml,
  parseDoctorBangladeshListingHtml,
  parseDoctorBangladeshProfileHtml,
  parseDoctorBangladeshSingleClinicHtml,
  parseOverpassResponseNodes,
  resolveLocationCoordinatesAndDistance,
  resolveNearestDoctorBangladeshCity,
} from './doctor-bangladesh-engine';

test('resolveNearestDoctorBangladeshCity resolves nearest Bangladesh division and city hub from GPS coordinates', () => {
  // Sylhet coordinates (24.8949, 91.8687)
  const sylhetMatch = resolveNearestDoctorBangladeshCity(24.895, 91.868, true);
  assert.equal(sylhetMatch.slug, 'sylhet');
  assert.equal(sylhetMatch.division, 'Sylhet');

  // Bogura coordinates (24.8481, 89.3730): when divisionsOnly=false -> bogra; when divisionsOnly=true -> rajshahi
  const bograHub = resolveNearestDoctorBangladeshCity(24.8481, 89.373, false);
  assert.equal(bograHub.slug, 'bogra');
  assert.equal(bograHub.division, 'Rajshahi');

  const bograDivisionOnly = resolveNearestDoctorBangladeshCity(
    24.8481,
    89.373,
    true
  );
  assert.equal(bograDivisionOnly.slug, 'rajshahi');
  assert.equal(bograDivisionOnly.division, 'Rajshahi');
});

test('normalizeDoctorBangladeshCitySlug and SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG cover all 64 districts of Bangladesh and 23 specialties', () => {
  assert.equal(DOCTOR_BANGLADESH_CITIES.length, 64);
  assert.equal(Object.keys(SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG).length, 23);

  assert.equal(normalizeDoctorBangladeshCitySlug('Dhaka'), 'dhaka');
  assert.equal(normalizeDoctorBangladeshCitySlug('Chattogram'), 'chittagong');
  assert.equal(normalizeDoctorBangladeshCitySlug('Rajshahi'), 'rajshahi');
  assert.equal(normalizeDoctorBangladeshCitySlug('Khulna'), 'khulna');
  assert.equal(normalizeDoctorBangladeshCitySlug('Sylhet'), 'sylhet');
  assert.equal(normalizeDoctorBangladeshCitySlug('Rangpur'), 'rangpur');
  assert.equal(normalizeDoctorBangladeshCitySlug('Barishal'), 'barisal');
  assert.equal(normalizeDoctorBangladeshCitySlug('Mymensingh'), 'mymensingh');
  assert.equal(normalizeDoctorBangladeshCitySlug('Cumilla'), 'comilla');
  assert.equal(normalizeDoctorBangladeshCitySlug('Bogura'), 'bogra');
  assert.equal(normalizeDoctorBangladeshCitySlug('Narayanganj'), 'narayanganj');
  assert.equal(normalizeDoctorBangladeshCitySlug('Pabna'), 'pabna');
  assert.equal(normalizeDoctorBangladeshCitySlug('Kushtia'), 'kushtia');
  assert.equal(normalizeDoctorBangladeshCitySlug('Gazipur'), 'gazipur');
  assert.equal(normalizeDoctorBangladeshCitySlug('যশোর'), 'jashore');
  assert.equal(normalizeDoctorBangladeshCitySlug("Cox's Bazar"), 'coxsbazar');
  assert.equal(normalizeDoctorBangladeshCitySlug('দিনাজপুর'), 'dinajpur');

  const cardioRajUrls = buildDoctorBangladeshSpecialtyUrls(
    'CARDIOLOGY',
    'rajshahi'
  );
  assert.equal(
    cardioRajUrls[0],
    'https://www.doctorbangladesh.com/cardiologist-rajshahi/'
  );

  const hospCumillaUrls = buildDoctorBangladeshHospitalsUrls('comilla');
  assert.ok(
    hospCumillaUrls.includes(
      'https://www.doctorbangladesh.com/hospitals-cumilla/'
    )
  );
});

test('parseDoctorBangladeshListingHtml extracts doctors, degrees, experience, rating, and profile_url', () => {
  const sampleHtml = `
    <div class="doctors" id="doctor-list-container">
      <div class="doctor" style="position:relative;">
        <div class="photo">
          <a href="https://www.doctorbangladesh.com/dr-bijoy-dutta/">
            <img src="https://www.doctorbangladesh.com/wp-content/uploads/2020/08/Dr.-Bijoy-Dutta-1.jpg" alt="Dr. Bijoy Dutta" />
          </a>
        </div>
        <div class="info">
          <h3 class="title">
            <a href="https://www.doctorbangladesh.com/dr-bijoy-dutta/">Dr. Bijoy Dutta</a>
          </h3>
          <ul class="doctor-info">
            <li title="Degree">MBBS (DMC), MD (Cardiology), FSCAI (USA)</li>
            <li>BMDC Reg. No: A-48120</li>
            <li class="experience" title="Experiences"><span style="color:green"><strong>18+ Years of Experience in Advanced Cardiac Care</strong></span></li>
            <li class="speciality" title="Specialty">Clinical &amp; Interventional Cardiologist</li>
            <li title="Designation"><small><strong>Consultant, Dept. of Cardiology</strong></small></li>
            <li title="Workplace">Square Hospital Ltd, Dhaka</li>
            <li class="ratings" title="ratings">
              <span class="genesis-rating-summary">
                <span style="color: #ffb100;">&#9733;</span>
                <span style="color: #ffb100;">&#9733;</span>
                <span style="color: #ffb100;">&#9733;</span>
                <span style="color: #ffb100;">&#9733;</span>
                <span style="background: linear-gradient(90deg, #ffb100 50%, #ccc 50%);">&#9733;</span>
                <span style="color: #666;">(143)</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  `;

  const doctors = parseDoctorBangladeshListingHtml(
    sampleHtml,
    'dhaka',
    'CARDIOLOGY'
  );
  assert.equal(doctors.length, 1);
  assert.equal(doctors[0].doctor_name, 'Dr. Bijoy Dutta');
  assert.equal(doctors[0].bmdc_reg_no, 'A-48120');
  assert.equal(
    doctors[0].qualifications,
    'MBBS (DMC), MD (Cardiology), FSCAI (USA)'
  );
  assert.equal(
    doctors[0].experience_years,
    '18+ Years of Experience in Advanced Cardiac Care'
  );
  assert.equal(doctors[0].rating, 4.5);
  assert.equal(doctors[0].review_count, 143);
  assert.equal(
    doctors[0].profile_url,
    'https://www.doctorbangladesh.com/dr-bijoy-dutta/'
  );
});

test('parseDoctorBangladeshProfileHtml extracts multiple Chamber & Appointment blocks', () => {
  const profileHtml = `
    <div class="entry-content">
      <h2>Chamber &amp; Appointment</h2>
      <p>
        <strong><a href="https://www.doctorbangladesh.com/popular-rajshahi-doctor-list-contact/">Popular Diagnostic Center, Rajshahi</a></strong></br>
        Address: House # 474, Chowdhury Tower, Laxmipur, Rajshahi</br>
        <strong>Visiting Hour: 5pm to 10pm (Closed: Friday)</strong></br>
        Appointment: +8809666787811</br>
        <a class="call-now" href="tel:+8809666787811">Call Now</a>
      </p>
      <p>
        <strong>Labaid Diagnostic, Rajshahi</strong><br/>
        Address: House # 621, Shershah Road, Laxmipur, Rajshahi<br/>
        Visiting Hour: 3pm to 5pm (Sat - Thu)<br/>
        Appointment: +8801766662727
      </p>
      <h2>About Doctor</h2>
      <p>BMDC Reg. No: A-31902</p>
    </div>
  `;

  const parsed = parseDoctorBangladeshProfileHtml(profileHtml);
  assert.equal(parsed.chambers.length, 2);
  assert.equal(
    parsed.chambers[0].chamberName,
    'Popular Diagnostic Center, Rajshahi'
  );
  assert.equal(
    parsed.chambers[0].address,
    'House # 474, Chowdhury Tower, Laxmipur, Rajshahi'
  );
  assert.equal(
    parsed.chambers[0].visitingHours,
    '5pm to 10pm (Closed: Friday)'
  );
  assert.equal(parsed.chambers[0].appointmentPhone, '+8809666787811');
  assert.equal(parsed.chambers[1].chamberName, 'Labaid Diagnostic, Rajshahi');
  assert.equal(parsed.bmdcRegNo, 'A-31902');
});

test('parseDoctorBangladeshHospitalsListHtml and parseDoctorBangladeshSingleClinicHtml extract clinics and roster', () => {
  const hospitalsHtml = `
    <div class="entry-content">
      <ul class="hospital-grid">
        <li class="hospital-item"><a href="https://www.doctorbangladesh.com/popular-rajshahi-doctor-list-contact/">Popular Diagnostic Center Rajshahi</a></li>
        <li class="hospital-item"><a href="https://www.doctorbangladesh.com/labaid-diagnostic-rajshahi-doctor-list-contact/">Labaid Hospital Rajshahi</a></li>
      </ul>
    </div>
  `;

  const clinics = parseDoctorBangladeshHospitalsListHtml(
    hospitalsHtml,
    'rajshahi'
  );
  assert.equal(clinics.length, 2);
  assert.equal(clinics[0].name, 'Popular Diagnostic Center Rajshahi');

  const singleClinicHtml = `
    <h1 class="entry-title">Popular Diagnostic Center Rajshahi Doctor List &amp; Contact</h1>
    <div class="entry-content">
      <h2>Address &amp; Contact</h2>
      <p>
        <strong>Popular Diagnostic Center, Rajshahi</strong><br />
        Address: House # 474, Chowdhury Tower, Laxmipur, Rajshahi<br />
        Contact: +8809666787811<br />
        <a class="call-now" href="tel:+8809666787811">Call Now</a>
      </p>
      <div class="doctors">
        <div class="doctor">
          <div class="info">
            <h3 class="title"><a href="https://www.doctorbangladesh.com/dr-md-rais-uddin/">Prof. Dr. Md. Rais Uddin Mondol</a></h3>
            <ul class="doctor-info">
              <li title="Degree">MBBS, FCPS (Medicine), MD (Cardiology)</li>
              <li class="speciality" title="Specialty">Cardiology Specialist</li>
              <li title="Designation"><small><strong>Professor &amp; Head, Cardiology</strong></small></li>
              <li title="Workplace">Rajshahi Medical College &amp; Hospital</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;

  const detail = parseDoctorBangladeshSingleClinicHtml(
    singleClinicHtml,
    'https://www.doctorbangladesh.com/popular-rajshahi-doctor-list-contact/',
    'rajshahi'
  );
  assert.equal(detail.name, 'Popular Diagnostic Center, Rajshahi');
  assert.equal(
    detail.address,
    'House # 474, Chowdhury Tower, Laxmipur, Rajshahi'
  );
  assert.equal(detail.contact_phone, '+8809666787811');
  assert.equal(detail.doctors_roster.length, 1);
  assert.equal(
    detail.doctors_roster[0].doctor_name,
    'Prof. Dr. Md. Rais Uddin Mondol'
  );
});

test('resolveLocationCoordinatesAndDistance matches OSM Overpass nodes and calculates distanceMeters', () => {
  const osmNodes = parseOverpassResponseNodes({
    elements: [
      {
        type: 'node',
        lat: 24.3724,
        lon: 88.5838,
        tags: { name: 'Popular Diagnostic Center Rajshahi' },
      },
    ],
  });
  assert.equal(osmNodes.length, 1);

  const matched = resolveLocationCoordinatesAndDistance(
    'Popular Diagnostic Center, Rajshahi',
    'Laxmipur, Rajshahi',
    'rajshahi',
    osmNodes,
    24.372,
    88.5842
  );
  assert.equal(matched.osmMatched, true);
  assert.ok(typeof matched.distanceMeters === 'number');
  assert.ok(matched.distanceMeters! < 200);
});

test('buildDoctorBangladeshFallbackUrls cascades from requested specialty+city to parent specialty+city and specialty+dhaka', async () => {
  const {
    buildDoctorBangladeshFallbackUrls,
    getParentSpecialtyFallbackKey,
  } = await import('./doctor-bangladesh-engine.ts');

  assert.equal(getParentSpecialtyFallbackKey('NEPHROLOGY'), 'INTERNAL_MEDICINE');
  assert.equal(getParentSpecialtyFallbackKey('UROLOGY'), 'GENERAL_SURGERY');

  const urls = buildDoctorBangladeshFallbackUrls('NEPHROLOGY', 'natore');
  assert.equal(urls.parentSpecialtyKey, 'INTERNAL_MEDICINE');
  assert.ok(
    urls.parentCityUrls.includes(
      'https://www.doctorbangladesh.com/medicine-specialist-natore/'
    )
  );
  assert.equal(
    urls.dhakaSpecialtyUrl,
    'https://www.doctorbangladesh.com/nephrologist-dhaka/'
  );
});

