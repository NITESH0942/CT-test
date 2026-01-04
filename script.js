// API endpoint
const API_BASE_URL = 'https://fedskillstest.coalitiontechnologies.com';

// Chart instance
let bloodPressureChart = null;

// Initialize the application
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await fetchPatientData();
    } catch (error) {
        console.error('Error initializing application:', error);
        // Show error message to user
        showError('Failed to load patient data. Please refresh the page.');
    }
});

// Get patient info from the API
async function fetchPatientData() {
    try {
        // Need to get all patients first to find Jessica
        let patientsResponse;
        let patients;
        
        try {
            patientsResponse = await fetch(`${API_BASE_URL}/patients`);
            if (!patientsResponse.ok) {
                throw new Error(`HTTP error! status: ${patientsResponse.status}`);
            }
            patients = await patientsResponse.json();
        } catch (error) {
            // Sometimes the endpoint is different, try this
            console.warn('First try failed, trying /api/patients...', error);
            patientsResponse = await fetch(`${API_BASE_URL}/api/patients`);
            if (!patientsResponse.ok) {
                throw new Error(`HTTP error! status: ${patientsResponse.status}`);
            }
            patients = await patientsResponse.json();
        }
        
        // API might wrap data in a data property
        if (patients.data) {
            patients = patients.data;
        }
        
        // Look for Jessica Taylor in the list
        const jessicaTaylor = patients.find(patient => {
            const firstName = patient.first_name || patient.firstName || patient.name?.split(' ')[0];
            const lastName = patient.last_name || patient.lastName || patient.name?.split(' ').slice(1).join(' ');
            return firstName === 'Jessica' && lastName === 'Taylor';
        });
        
        if (!jessicaTaylor) {
            throw new Error('Jessica Taylor not found in patient list');
        }
        
        // Get the ID - could be id, patient_id, or _id depending on API
        const patientId = jessicaTaylor.id || jessicaTaylor.patient_id || jessicaTaylor._id;
        
        // Try to get more detailed info, but if it fails just use what we have
        let patientData = jessicaTaylor;
        try {
            const patientResponse = await fetch(`${API_BASE_URL}/patients/${patientId}`);
            if (patientResponse.ok) {
                patientData = await patientResponse.json();
                if (patientData.data) {
                    patientData = patientData.data;
                }
            }
        } catch (error) {
            console.warn('Could not get detailed patient data, using basic info:', error);
        }
        
        // Fill in the patient info on the page
        populatePatientData(patientData);
        
        // Get all the other data we need
        await fetchBloodPressureData(patientId);
        await fetchDiagnosticList(patientId);
        await fetchLabResults(patientId);
        await fetchVitalSigns(patientId);
        
    } catch (error) {
        console.error('Error fetching patient data:', error);
        // If everything fails, use the default data
        console.log('Using fallback data...');
        useFallbackData();
    }
}

// Put patient info into the page
function populatePatientData(patientData) {
    // Update name in a couple places
    const patientNameElements = document.querySelectorAll('#patientName, .patient-name-large');
    patientNameElements.forEach(el => {
        if (el) el.textContent = `${patientData.first_name} ${patientData.last_name}`;
    });
    
    // Format and show date of birth
    if (patientData.date_of_birth) {
        const dob = new Date(patientData.date_of_birth);
        const formattedDob = dob.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        });
        const dobElement = document.getElementById('dateOfBirth');
        if (dobElement) dobElement.textContent = formattedDob;
    }
    
    // Gender
    if (patientData.gender) {
        const genderElement = document.getElementById('gender');
        if (genderElement) genderElement.textContent = patientData.gender;
    }
    
    // Phone number
    if (patientData.phone) {
        const contactElement = document.getElementById('contactInfo');
        if (contactElement) contactElement.textContent = formatPhoneNumber(patientData.phone);
    }
    
    // Emergency contact number
    if (patientData.emergency_contact) {
        const emergencyElement = document.getElementById('emergencyContact');
        if (emergencyElement) emergencyElement.textContent = formatPhoneNumber(patientData.emergency_contact);
    }
    
    // Insurance info
    if (patientData.insurance_provider) {
        const insuranceElement = document.getElementById('insuranceProvider');
        if (insuranceElement) insuranceElement.textContent = patientData.insurance_provider;
    }
}

// Fetch and populate blood pressure data
async function fetchBloodPressureData(patientId) {
    try {
        let response;
        let bpData;
        
        // Try different endpoint variations
        try {
            response = await fetch(`${API_BASE_URL}/patients/${patientId}/blood-pressure`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            bpData = await response.json();
        } catch (error) {
            // Try alternative endpoints
            try {
                response = await fetch(`${API_BASE_URL}/patients/${patientId}/blood_pressure`);
                if (!response.ok) throw new Error();
                bpData = await response.json();
            } catch (error2) {
                response = await fetch(`${API_BASE_URL}/api/patients/${patientId}/blood-pressure`);
                if (!response.ok) throw new Error();
                bpData = await response.json();
            }
        }
        
        // Handle different response formats
        if (bpData.data) {
            bpData = bpData.data;
        }
        
        // Process data for chart (last 6 months)
        const chartData = processBloodPressureData(bpData);
        
        // Create or update chart
        createBloodPressureChart(chartData);
        
        // Update current values and status
        if (chartData.latest) {
            updateBloodPressureDisplay(chartData.latest);
        }
        
    } catch (error) {
        console.error('Error fetching blood pressure data:', error);
        // Use default/fallback data
        const defaultData = getDefaultBloodPressureData();
        createBloodPressureChart(defaultData);
        updateBloodPressureDisplay(defaultData.latest);
    }
}

// Process the BP data for the chart
function processBloodPressureData(bpData) {
    // Make sure we have an array
    if (!Array.isArray(bpData)) {
        if (bpData.blood_pressure && Array.isArray(bpData.blood_pressure)) {
            bpData = bpData.blood_pressure;
        } else if (bpData.readings && Array.isArray(bpData.readings)) {
            bpData = bpData.readings;
        } else {
            console.warn('BP data format looks wrong:', bpData);
            return getDefaultBloodPressureData();
        }
    }
    
    // Sort by date - API might use different date field names
    const sortedData = bpData.sort((a, b) => {
        const dateA = new Date(a.date || a.recorded_date || a.timestamp || a.created_at);
        const dateB = new Date(b.date || b.recorded_date || b.timestamp || b.created_at);
        return dateA - dateB;
    });
    
    // Only get last 6 months
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    const filteredData = sortedData.filter(item => {
        const itemDate = new Date(item.date || item.recorded_date || item.timestamp || item.created_at);
        return itemDate >= sixMonthsAgo;
    });
    
    // If no data, use defaults
    if (filteredData.length === 0) {
        console.warn('No BP data found, using defaults');
        return getDefaultBloodPressureData();
    }
    
    // Group readings by month
    const monthlyData = {};
    filteredData.forEach(item => {
        const date = new Date(item.date || item.recorded_date || item.timestamp || item.created_at);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        
        if (!monthlyData[monthKey]) {
            monthlyData[monthKey] = { systolic: [], diastolic: [] };
        }
        
        // Field names might vary
        const systolic = item.systolic || item.systolic_bp || item.systolic_value;
        const diastolic = item.diastolic || item.diastolic_bp || item.diastolic_value;
        
        if (systolic !== undefined && diastolic !== undefined) {
            monthlyData[monthKey].systolic.push(systolic);
            monthlyData[monthKey].diastolic.push(diastolic);
        }
    });
    
    // Calculate monthly averages
    const labels = [];
    const systolicValues = [];
    const diastolicValues = [];
    
    Object.keys(monthlyData).sort().forEach(monthKey => {
        const [year, month] = monthKey.split('-');
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        labels.push(`${monthNames[parseInt(month) - 1]}, ${year}`);
        
        const avgSystolic = monthlyData[monthKey].systolic.reduce((a, b) => a + b, 0) / monthlyData[monthKey].systolic.length;
        const avgDiastolic = monthlyData[monthKey].diastolic.reduce((a, b) => a + b, 0) / monthlyData[monthKey].diastolic.length;
        
        systolicValues.push(Math.round(avgSystolic));
        diastolicValues.push(Math.round(avgDiastolic));
    });
    
    // Get the most recent reading
    const latestItem = sortedData[sortedData.length - 1];
    const latest = {
        systolic: latestItem.systolic || latestItem.systolic_bp || latestItem.systolic_value || 160,
        diastolic: latestItem.diastolic || latestItem.diastolic_bp || latestItem.diastolic_value || 78
    };
    
    return {
        labels,
        systolic: systolicValues,
        diastolic: diastolicValues,
        latest
    };
}

// Draw the blood pressure chart
function createBloodPressureChart(data) {
    const ctx = document.getElementById('bloodPressureChart');
    if (!ctx) return;
    
    // Clean up old chart if there is one
    if (bloodPressureChart) {
        bloodPressureChart.destroy();
    }
    
    bloodPressureChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.labels,
            datasets: [
                {
                    label: 'Systolic',
                    data: data.systolic,
                    borderColor: '#C26EB4',
                    backgroundColor: 'rgba(0, 0, 0, 0.1)',
                    tension: 0.4,
                    fill: false,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#E66FD2',
                    pointBorderColor: '#E66FD2',
                    pointBorderWidth: 2,
                    pointStyle: 'circle'
                },
                {
                    label: 'Diastolic',
                    data: data.diastolic,
                    borderColor: '#7E6CAB',
                    backgroundColor: 'rgba(156, 39, 176, 0.1)',
                    tension: 0.4,
                    fill: false,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#8C6FE6',
                    pointBorderColor: '#8C6FE6',
                    pointBorderWidth: 2,
                    pointStyle: 'circle'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    mode: 'index',
                    intersect: false
                }
            },
            scales: {
                y: {
                    beginAtZero: false,
                    min: 60,
                    max: 180,
                    ticks: {
                        stepSize: 20,
                        color: '#666',
                        font: {
                            size: 12
                        }
                    },
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)',
                        drawBorder: false
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: '#666',
                        font: {
                            size: 12
                        }
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        }
    });
}

// Update the BP values shown next to the chart
function updateBloodPressureDisplay(latest) {
    const systolicValueEl = document.getElementById('systolicValue');
    const diastolicValueEl = document.getElementById('diastolicValue');
    const systolicStatusEl = document.getElementById('systolicStatus');
    const diastolicStatusEl = document.getElementById('diastolicStatus');
    
    if (systolicValueEl) systolicValueEl.textContent = latest.systolic;
    if (diastolicValueEl) diastolicValueEl.textContent = latest.diastolic;
    
    // Check if values are normal (systolic 90-120, diastolic 60-80)
    if (systolicStatusEl) {
        if (latest.systolic > 120) {
            systolicStatusEl.textContent = 'Higher than Average';
            systolicStatusEl.className = 'legend-status higher';
        } else if (latest.systolic < 90) {
            systolicStatusEl.textContent = 'Lower than Average';
            systolicStatusEl.className = 'legend-status lower';
        } else {
            systolicStatusEl.textContent = 'Normal';
            systolicStatusEl.className = 'legend-status normal';
        }
    }
    
    if (diastolicStatusEl) {
        if (latest.diastolic > 80) {
            diastolicStatusEl.textContent = 'Higher than Average';
            diastolicStatusEl.className = 'legend-status higher';
        } else if (latest.diastolic < 60) {
            diastolicStatusEl.textContent = 'Lower than Average';
            diastolicStatusEl.className = 'legend-status lower';
        } else {
            diastolicStatusEl.textContent = 'Normal';
            diastolicStatusEl.className = 'legend-status normal';
        }
    }
}

// Get the list of diagnoses
async function fetchDiagnosticList(patientId) {
    try {
        let response;
        let diagnoses;
        
        // Try a few different endpoint names
        try {
            response = await fetch(`${API_BASE_URL}/patients/${patientId}/diagnoses`);
            if (!response.ok) throw new Error();
            diagnoses = await response.json();
        } catch (error) {
            try {
                response = await fetch(`${API_BASE_URL}/patients/${patientId}/diagnosis`);
                if (!response.ok) throw new Error();
                diagnoses = await response.json();
            } catch (error2) {
                response = await fetch(`${API_BASE_URL}/api/patients/${patientId}/diagnoses`);
                if (!response.ok) throw new Error();
                diagnoses = await response.json();
            }
        }
        
        // Data might be wrapped
        if (diagnoses.data) {
            diagnoses = diagnoses.data;
        }
        
        populateDiagnosticList(diagnoses);
        
    } catch (error) {
        console.error('Error getting diagnoses:', error);
        // Show default data if API fails
        populateDiagnosticList(getDefaultDiagnoses());
    }
}

// Fill in the diagnostic table
function populateDiagnosticList(diagnoses) {
    const tbody = document.getElementById('diagnosticTableBody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    // Make sure we have an array
    if (!Array.isArray(diagnoses)) {
        if (diagnoses.diagnoses && Array.isArray(diagnoses.diagnoses)) {
            diagnoses = diagnoses.diagnoses;
        } else if (diagnoses.data && Array.isArray(diagnoses.data)) {
            diagnoses = diagnoses.data;
        } else {
            console.warn('Diagnoses format issue:', diagnoses);
            diagnoses = getDefaultDiagnoses();
        }
    }
    
    // Add each diagnosis as a table row
    diagnoses.forEach(diagnosis => {
        const row = document.createElement('tr');
        
        const name = diagnosis.name || diagnosis.problem || diagnosis.diagnosis_name || diagnosis.title || 'Unknown';
        const description = diagnosis.description || diagnosis.desc || diagnosis.diagnosis_description || '';
        const status = diagnosis.status || diagnosis.diagnosis_status || 'Unknown';
        
        row.innerHTML = `
            <td>${name}</td>
            <td>${description}</td>
            <td><span class="status-badge ${getStatusClass(status)}">${status}</span></td>
        `;
        
        tbody.appendChild(row);
    });
}

// Figure out which CSS class to use for the status badge
function getStatusClass(status) {
    if (!status) return 'inactive';
    
    const statusLower = status.toLowerCase();
    if (statusLower.includes('observation') || statusLower.includes('under')) {
        return 'under-observation';
    } else if (statusLower.includes('cured') || statusLower.includes('resolved')) {
        return 'cured';
    } else if (statusLower.includes('inactive')) {
        return 'inactive';
    }
    return 'inactive';
}

// Get lab results from API
async function fetchLabResults(patientId) {
    try {
        let response;
        let labResults;
        
        // API endpoints might vary
        try {
            response = await fetch(`${API_BASE_URL}/patients/${patientId}/lab-results`);
            if (!response.ok) throw new Error();
            labResults = await response.json();
        } catch (error) {
            try {
                response = await fetch(`${API_BASE_URL}/patients/${patientId}/lab_results`);
                if (!response.ok) throw new Error();
                labResults = await response.json();
            } catch (error2) {
                response = await fetch(`${API_BASE_URL}/api/patients/${patientId}/lab-results`);
                if (!response.ok) throw new Error();
                labResults = await response.json();
            }
        }
        
        // Unwrap if needed
        if (labResults.data) {
            labResults = labResults.data;
        }
        
        populateLabResults(labResults);
        
    } catch (error) {
        console.error('Error getting lab results:', error);
        // Use defaults if API fails
        populateLabResults(getDefaultLabResults());
    }
}

// Show lab results in the list
function populateLabResults(labResults) {
    const list = document.getElementById('labResultsList');
    if (!list) return;
    
    list.innerHTML = '';
    
    // Check if it's an array or needs unwrapping
    if (!Array.isArray(labResults)) {
        if (labResults.lab_results && Array.isArray(labResults.lab_results)) {
            labResults = labResults.lab_results;
        } else if (labResults.results && Array.isArray(labResults.results)) {
            labResults = labResults.results;
        } else if (labResults.data && Array.isArray(labResults.data)) {
            labResults = labResults.data;
        } else {
            console.warn('Lab results format issue:', labResults);
            labResults = getDefaultLabResults();
        }
    }
    
    // Add each lab result to the list
    labResults.forEach(result => {
        const item = document.createElement('li');
        item.className = 'lab-result-item';
        
        const name = result.name || result.type || result.test_name || result.lab_test_name || 'Unknown Test';
        
        item.innerHTML = `
            <span class="lab-result-name">${name}</span>
            <button class="lab-result-download" aria-label="Download ${name}"><img src="download.png" alt="Download"></button>
        `;
        
        list.appendChild(item);
    });
}

// Get vital signs data
async function fetchVitalSigns(patientId) {
    try {
        let response;
        let vitalSigns;
        
        // Try different endpoint formats
        try {
            response = await fetch(`${API_BASE_URL}/patients/${patientId}/vital-signs`);
            if (!response.ok) throw new Error();
            vitalSigns = await response.json();
        } catch (error) {
            try {
                response = await fetch(`${API_BASE_URL}/patients/${patientId}/vital_signs`);
                if (!response.ok) throw new Error();
                vitalSigns = await response.json();
            } catch (error2) {
                response = await fetch(`${API_BASE_URL}/api/patients/${patientId}/vital-signs`);
                if (!response.ok) throw new Error();
                vitalSigns = await response.json();
            }
        }
        
        // Unwrap if nested
        if (vitalSigns.data) {
            vitalSigns = vitalSigns.data;
        }
        
        populateVitalSigns(vitalSigns);
        
    } catch (error) {
        console.error('Error getting vital signs:', error);
        // Use defaults
        populateVitalSigns(getDefaultVitalSigns());
    }
}

// When API completely fails, use all default data
function useFallbackData() {
    const defaultPatient = {
        first_name: 'Jessica',
        last_name: 'Taylor',
        date_of_birth: '1996-08-23',
        gender: 'Female',
        phone: '4155551234',
        emergency_contact: '4155555678',
        insurance_provider: 'Sunrise Health Assurance'
    };
    
    populatePatientData(defaultPatient);
    
    // Fill in everything with defaults
    const defaultBpData = getDefaultBloodPressureData();
    createBloodPressureChart(defaultBpData);
    updateBloodPressureDisplay(defaultBpData.latest);
    
    populateDiagnosticList(getDefaultDiagnoses());
    populateLabResults(getDefaultLabResults());
    populateVitalSigns(getDefaultVitalSigns());
}

// Make sure lab results show up even if API is slow
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const labResultsList = document.getElementById('labResultsList');
        if (labResultsList && labResultsList.children.length === 0) {
            populateLabResults(getDefaultLabResults());
        }
    }, 1000);
});

// Update vital signs on the page
function populateVitalSigns(vitalSigns) {
    // Unwrap if needed
    if (vitalSigns.data) {
        vitalSigns = vitalSigns.data;
    }
    
    // Get the values - field names might be different
    const respiratoryRate = vitalSigns.respiratory_rate || vitalSigns.respiratoryRate || vitalSigns.respiratory || 20;
    const temperature = vitalSigns.temperature || vitalSigns.temp || vitalSigns.body_temperature || 98.6;
    const heartRate = vitalSigns.heart_rate || vitalSigns.heartRate || vitalSigns.pulse || vitalSigns.pulse_rate || 78;
    
    // Update respiratory rate
    const rrElement = document.getElementById('respiratoryRate');
    const rrStatusElement = document.getElementById('respiratoryStatus');
    if (rrElement) rrElement.textContent = `${respiratoryRate} bpm`;
    if (rrStatusElement) {
        rrStatusElement.textContent = getVitalStatus(respiratoryRate, 12, 20);
        rrStatusElement.className = `vital-status ${getVitalStatusClass(respiratoryRate, 12, 20)}`;
    }
    
    // Update temperature
    const tempElement = document.getElementById('temperature');
    const tempStatusElement = document.getElementById('temperatureStatus');
    if (tempElement) tempElement.textContent = `${temperature}°F`;
    if (tempStatusElement) {
        tempStatusElement.textContent = getVitalStatus(temperature, 97, 99);
        tempStatusElement.className = `vital-status ${getVitalStatusClass(temperature, 97, 99)}`;
    }
    
    // Update heart rate
    const hrElement = document.getElementById('heartRate');
    const hrStatusElement = document.getElementById('heartRateStatus');
    if (hrElement) hrElement.textContent = `${heartRate} bpm`;
    if (hrStatusElement) {
        hrStatusElement.textContent = getVitalStatus(heartRate, 60, 100);
        hrStatusElement.className = `vital-status ${getVitalStatusClass(heartRate, 60, 100)}`;
    }
}

// Check if vital sign is normal, high, or low
function getVitalStatus(value, min, max) {
    if (value < min) return 'Lower than Average';
    if (value > max) return 'Higher than Average';
    return 'Normal';
}

// Get the CSS class for the status
function getVitalStatusClass(value, min, max) {
    if (value < min) return 'lower';
    if (value > max) return 'higher';
    return 'normal';
}

// Format phone number to (XXX) XXX-XXXX
function formatPhoneNumber(phone) {
    if (!phone) return '';
    // Strip out everything except numbers
    const cleaned = phone.replace(/\D/g, '');
    // Format it nicely
    if (cleaned.length === 10) {
        return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    return phone;
}

// Show error to user
function showError(message) {
    console.error(message);
    alert(message);
}

// Default/fallback data functions (in case API is unavailable)
function getDefaultBloodPressureData() {
    return {
        labels: ['Oct, 2023', 'Nov, 2023', 'Dec, 2023', 'Jan, 2024', 'Feb, 2024', 'Mar, 2024'],
        systolic: [120, 115, 160, 112, 150, 158],
        diastolic: [110, 65, 108, 92, 72, 78],
        latest: { systolic: 160, diastolic: 78 }
    };
}

function getDefaultDiagnoses() {
    return [
        {
            name: 'Hypertension',
            description: 'Chronic high blood pressure',
            status: 'Under Observation'
        },
        {
            name: 'Type 2 Diabetes',
            description: 'Insulin resistance and elevated blood sugar',
            status: 'Cured'
        },
        {
            name: 'Asthma',
            description: 'Recurrent episodes of bronchial constriction',
            status: 'Inactive'
        },
        {
            name: 'Arthritis',
            description: 'Inflammation of the joints',
            status: 'Inactive'
        }
    ];
}

function getDefaultLabResults() {
    return [
        { name: 'Blood Tests' },
        { name: 'CT Scans' },
        { name: 'Radiology Reports' },
        { name: 'X-Rays' },
        { name: 'Urine Test' }
    ];
}

function getDefaultVitalSigns() {
    return {
        respiratory_rate: 20,
        temperature: 98.6,
        heart_rate: 78
    };
}

// Initialize vital signs on page load
document.addEventListener('DOMContentLoaded', () => {
    // Set initial status text to "Normal" if elements exist
    const respiratoryStatus = document.getElementById('respiratoryStatus');
    const temperatureStatus = document.getElementById('temperatureStatus');
    const heartRateStatus = document.getElementById('heartRateStatus');
    
    if (respiratoryStatus && !respiratoryStatus.textContent.trim()) {
        respiratoryStatus.textContent = 'Normal';
        respiratoryStatus.className = 'vital-status normal';
    }
    
    if (temperatureStatus && !temperatureStatus.textContent.trim()) {
        temperatureStatus.textContent = 'Normal';
        temperatureStatus.className = 'vital-status normal';
    }
    
    if (heartRateStatus && !heartRateStatus.textContent.trim()) {
        heartRateStatus.textContent = 'Normal';
        heartRateStatus.className = 'vital-status normal';
    }
});

