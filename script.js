// API Base URL - Update this to match your backend server
const API_BASE_URL = 'http://localhost:5555/api';

// Problem Types with different time slots
const PROBLEM_TYPES = {
    'cardiologist': {
        name: 'Cardiologist (Heart Specialist)',
        timeSlots: ['08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '11:00 AM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM'],
        description: 'Heart and cardiovascular conditions'
    },
    'dermatologist': {
        name: 'Dermatologist (Skin Specialist)', 
        timeSlots: ['08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM'],
        description: 'Skin, hair, and nail conditions'
    },
    'general-practitioner': {
        name: 'General Practitioner (Family Doctor)',
        timeSlots: ['07:30 AM', '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM'],
        description: 'General health checkup and common ailments'
    },
    'orthopedic': {
        name: 'Orthopedic (Bone & Joint Specialist)',
        timeSlots: ['08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '12:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM'], 
        description: 'Bones, joints, and muscle conditions'
    },
    'pediatrician': {
        name: 'Pediatrician (Child Specialist)',
        timeSlots: ['08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM'],
        description: 'Child healthcare and development'
    },
    'gynecologist': {
        name: 'Gynecologist (Women\'s Health)',
        timeSlots: ['08:30 AM', '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '01:30 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM'],
        description: 'Women\'s reproductive health'
    }
};

// Map variables
let map;
let currentLabMarker;
let currentLabMarkerInfo;

// Initialize Map with Leaflet
function initializeMap() {
    if (!document.getElementById('map') || map) return;
    
    // Default center (Ahmedabad, India)
    const defaultCenter = [23.0225, 72.5714];
    
    map = L.map('map').setView(defaultCenter, 12);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

// Geocode address using Nominatim (OpenStreetMap)
async function geocodeAddress(address) {
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`
        );
        const data = await response.json();
        
        if (data && data.length > 0) {
            return {
                lat: parseFloat(data[0].lat),
                lng: parseFloat(data[0].lon),
                displayName: data[0].display_name
            };
        }
        return null;
    } catch (error) {
        console.error('Geocoding error:', error);
        return null;
    }
}

// Custom Alert Functions
function showCustomAlert(message, type = 'info', title = null) {
    const modal = document.getElementById('custom-alert-modal');
    const icon = document.getElementById('custom-alert-icon');
    const titleEl = document.getElementById('custom-alert-title');
    const messageEl = document.getElementById('custom-alert-message');
    
    // Set icon based on type
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-times-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    
    const titles = {
        success: 'Success',
        error: 'Error',
        warning: 'Warning',
        info: 'Information'
    };
    
    // Update icon
    icon.className = 'custom-alert-icon ' + type;
    icon.innerHTML = '<i class="fas ' + icons[type] + '"></i>';
    
    // Update title
    titleEl.textContent = title || titles[type];
    
    // Update message
    messageEl.textContent = message;
    
    // Show modal
    modal.classList.add('show');
    
    // Return a promise that resolves when user clicks OK
    return new Promise((resolve) => {
        const btn = document.getElementById('custom-alert-btn');
        const handler = () => {
            btn.removeEventListener('click', handler);
            resolve();
        };
        btn.addEventListener('click', handler);
    });
}

function closeCustomAlert() {
    const modal = document.getElementById('custom-alert-modal');
    modal.classList.remove('show');
}

// Replace default alert with custom alert
window.customAlert = showCustomAlert;

// ==================== BST Search Implementation ====================
class BSTNode {
    constructor(medicine) {
        this.medicine = medicine;
        this.name = medicine.name.toLowerCase();
        this.left = null;
        this.right = null;
    }
}

class MedicineBST {
    constructor() {
        this.root = null;
    }

    // Insert a medicine into the BST (sorted by name)
    insert(medicine) {
        const newNode = new BSTNode(medicine);
        if (!this.root) {
            this.root = newNode;
            return;
        }
        this._insertNode(this.root, newNode);
    }

    _insertNode(node, newNode) {
        if (newNode.name < node.name) {
            if (!node.left) {
                node.left = newNode;
            } else {
                this._insertNode(node.left, newNode);
            }
        } else {
            if (!node.right) {
                node.right = newNode;
            } else {
                this._insertNode(node.right, newNode);
            }
        }
    }

    // Search for medicines by prefix (autocomplete-style)
    searchByPrefix(prefix) {
        const results = [];
        prefix = prefix.toLowerCase();
        this._searchByPrefix(this.root, prefix, results);
        return results;
    }

    _searchByPrefix(node, prefix, results) {
        if (!node) return;
        
        // In-order traversal for sorted results
        this._searchByPrefix(node.left, prefix, results);
        
        if (node.name.startsWith(prefix) || node.name.includes(prefix)) {
            results.push(node.medicine);
        }
        
        this._searchByPrefix(node.right, prefix, results);
    }

    // Search for exact match
    searchExact(name) {
        return this._searchExact(this.root, name.toLowerCase());
    }

    _searchExact(node, name) {
        if (!node) return null;
        
        if (name === node.name) {
            return node.medicine;
        } else if (name < node.name) {
            return this._searchExact(node.left, name);
        } else {
            return this._searchExact(node.right, name);
        }
    }

    // Get all medicines in sorted order (in-order traversal)
    getAllSorted() {
        const results = [];
        this._inOrderTraversal(this.root, results);
        return results;
    }

    _inOrderTraversal(node, results) {
        if (!node) return;
        this._inOrderTraversal(node.left, results);
        results.push(node.medicine);
        this._inOrderTraversal(node.right, results);
    }

    // Build BST from array of medicines
    static buildFromArray(medicines) {
        const bst = new MedicineBST();
        // Sort medicines and insert in balanced way for optimal BST
        const sorted = [...medicines].sort((a, b) => a.name.localeCompare(b.name));
        bst._buildBalanced(sorted, 0, sorted.length - 1);
        return bst;
    }

    _buildBalanced(medicines, start, end) {
        if (start > end) return;
        
        const mid = Math.floor((start + end) / 2);
        this.insert(medicines[mid]);
        this._buildBalanced(medicines, start, mid - 1);
        this._buildBalanced(medicines, mid + 1, end);
    }
}

// Global BST instance for medicine search
let medicineBST = null;

function initializeMedicineBST(medicines) {
    medicineBST = MedicineBST.buildFromArray(medicines);
    console.log('Medicine BST initialized with', medicines.length, 'medicines');
}

function searchMedicinesBST(query) {
    if (!medicineBST || !query || query.length < 1) {
        return [];
    }
    return medicineBST.searchByPrefix(query.toLowerCase());
}

// ==================== End BST Implementation ====================

// Medicine and Lab Test Data
const medicineData = [
    { id: 1, name: "Crocin Advance 500mg", price: 40, img:"https://tse4.mm.bing.net/th/id/OIP.2kMMImtq9OlhN3UhTuMYSQHaGZ?pid=Api&P=0&h=180", description: "Fast-acting pain reliever and fever reducer. Contains Paracetamol 500mg.", usage: "Take 1-2 tablets every 4-6 hours as needed. Do not exceed 8 tablets in 24 hours.", sideEffects: "Rare side effects include nausea, allergic reactions. Consult doctor if symptoms persist.", requires_prescription: false },
    { id: 2, name: "Dolo 650 Tablet", price: 30, img: "https://tse1.mm.bing.net/th/id/OIP.m1XtOMW7fJKWK6dB-htXQwHaGd?pid=Api&P=0&h=180", description: "Effective for mild to moderate pain and fever. Contains Paracetamol 650mg.", usage: "Take 1 tablet every 4-6 hours. Maximum 4 tablets per day.", sideEffects: "Generally well tolerated. May cause liver damage if overdosed.", requires_prescription: false },
    { id: 3, name: "Vicks Vaporub 50g", price: 155, img: "https://tse2.mm.bing.net/th/id/OIP.mxvP1A4F2WZaZJTasTDhGwHaFu?pid=Api&P=0&h=180", description: "Topical cough suppressant and nasal decongestant. Provides relief from cold symptoms.", usage: "Apply to chest, throat, and back. Can also be used in steam inhalation.", sideEffects: "May cause skin irritation in sensitive individuals. For external use only.", requires_prescription: false },
    { id: 4, name: "Limcee Vitamin C", price: 105, img: "https://tse3.mm.bing.net/th/id/OIP.B7WbYJkU1VtEorrUZj8awwHaFi?pid=Api&P=0&h=180", description: "Chewable Vitamin C supplement. Boosts immunity and promotes healthy skin.", usage: "Chew 1-2 tablets daily or as directed by physician.", sideEffects: "High doses may cause stomach upset or diarrhea.", requires_prescription: false },
    { id: 5, name: "Volini Pain Spray", price: 195, img: "https://tse2.mm.bing.net/th/id/OIP.hPru1B62DsoqOWUAChYKnAHaKN?pid=Api&P=0&h=180", description: "Fast-acting pain relief spray for muscle and joint pain. Contains Diclofenac.", usage: "Spray on affected area 3-4 times daily. Do not use on broken skin.", sideEffects: "May cause mild skin irritation or redness at application site.", requires_prescription: false },
    { id: 6, name: "Revital H Daily", price: 550, img: "https://tse2.mm.bing.net/th/id/OIP.QIqG3uEpwhd_u4Cxt-k2oQHaJM?pid=Api&P=0&h=180", description: "Daily multivitamin with minerals and ginseng. Helps fight fatigue and boost energy.", usage: "Take 1 capsule daily after breakfast.", sideEffects: "Generally safe. May cause mild stomach upset in some individuals.", requires_prescription: false },
    { id: 7, name: "Digene Gel Mint", price: 145, img: "https://tse1.mm.bing.net/th/id/OIP.VTU5GTRTkfSw_XsBfPrJuwHaFy?pid=Api&P=0&h=180", description: "Antacid gel for quick relief from acidity, heartburn, and indigestion.", usage: "Take 1-2 teaspoons after meals or when needed.", sideEffects: "Prolonged use may cause constipation or diarrhea.", requires_prescription: false },
    { id: 8, name: "Omez Capsule", price: 175, img: "https://tse2.mm.bing.net/th/id/OIP.jh2ln4U8RewROKZw4R1LKgHaHa?pid=Api&P=0&h=180", description: "Proton pump inhibitor for treating acid reflux, GERD, and stomach ulcers.", usage: "Take 1 capsule before breakfast on empty stomach.", sideEffects: "May cause headache, nausea, or abdominal pain.", requires_prescription: true },
    { id: 9, name: "Zifi 200 Tablet", price: 108, img: "https://images.unsplash.com/photo-1471864190281-a93a3070b6de?w=400&h=400&fit=crop", description: "Antibiotic containing Cefixime. Used to treat bacterial infections.", usage: "Take as prescribed by doctor. Complete the full course.", sideEffects: "May cause diarrhea, nausea, or allergic reactions.", requires_prescription: true },
    { id: 10, name: "Allegra 120mg", price: 212, img: "https://tse4.mm.bing.net/th/id/OIP.YYU55BCW8jyVvaX7vJw-FAHaHa?pid=Api&P=0&h=180", description: "Non-drowsy antihistamine for allergies, hay fever, and hives.", usage: "Take 1 tablet once daily. Can be taken with or without food.", sideEffects: "Rare side effects include headache and drowsiness.", requires_prescription: false },
    { id: 11, name: "Combiflam", price: 45, img: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop", description: "Combination of Ibuprofen and Paracetamol for pain and inflammation.", usage: "Take 1 tablet 3 times daily after meals.", sideEffects: "May cause stomach upset. Avoid on empty stomach.", requires_prescription: false },
    { id: 12, name: "Pantocid 40", price: 160, img: "https://tse1.mm.bing.net/th/id/OIP.uPwlI4bKXXWRRDVG0y3lmwHaEj?pid=Api&P=0&h=180", description: "Pantoprazole tablet for treating gastric acid-related conditions.", usage: "Take 1 tablet daily before breakfast.", sideEffects: "May cause headache, diarrhea, or flatulence.", requires_prescription: true },
    { id: 13, name: "Shelcal 500", price: 115, img: "https://tse4.mm.bing.net/th/id/OIP.SEU8NTuAZ5t-nWsrAXLiuQHaHa?pid=Api&P=0&h=180", description: "Calcium and Vitamin D3 supplement for bone health.", usage: "Take 1 tablet twice daily after meals.", sideEffects: "May cause constipation or bloating in some cases.", requires_prescription: false },
    { id: 14, name: "Becosules Z", price: 45, img: "https://tse1.mm.bing.net/th/id/OIP.x1sgLEdbHWfZC8a7AOqTCwHaHr?pid=Api&P=0&h=180", description: "B-Complex with Zinc capsules. Supports nervous system and immunity.", usage: "Take 1 capsule daily after meals.", sideEffects: "Generally well tolerated. High doses may cause nausea.", requires_prescription: false },
    { id: 15, name: "Avil 25mg", price: 15, img: "https://tse4.mm.bing.net/th/id/OIP.myIYmKWRNoLQh0_DIA1YBwHaEv?pid=Api&P=0&h=180", description: "Antihistamine for allergic conditions, itching, and skin rashes.", usage: "Take 1 tablet 2-3 times daily as needed.", sideEffects: "May cause drowsiness. Avoid driving after taking.", requires_prescription: false },
    { id: 16, name: "Saridon", price: 42, img: "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop", description: "Triple-action formula for headache and body pain relief.", usage: "Take 1-2 tablets with water. Do not exceed 6 tablets daily.", sideEffects: "May cause dizziness or stomach upset.", requires_prescription: false },
    { id: 17, name: "Liv 52 Syrup", price: 130, img: "https://tse4.mm.bing.net/th/id/OIP.Ixp6VoerYyJiFZxnx4hCqAHaHa?pid=Api&P=0&h=180", description: "Herbal liver tonic that protects and improves liver function.", usage: "Take 2-3 teaspoons twice daily.", sideEffects: "Rare. May cause mild gastric discomfort.", requires_prescription: false },
    { id: 18, name: "Septilin", price: 150, img: "https://images.unsplash.com/photo-1512069772995-ec65ed45afd6?w=400&h=400&fit=crop", description: "Ayurvedic immunity booster with natural herbs.", usage: "Take 2 tablets twice daily for adults.", sideEffects: "Generally safe for long-term use.", requires_prescription: false },
    { id: 19, name: "Evyion 400", price: 32, img: "https://tse2.mm.bing.net/th/id/OIP.uf0pdiwMrtMb7U_4Wq81_AHaEv?pid=Api&P=0&h=180", description: "Vitamin E capsule for skin health and antioxidant support.", usage: "Take 1 capsule daily after meals.", sideEffects: "High doses may cause bleeding issues. Consult doctor.", requires_prescription: false },
    { id: 20, name: "Glycomet 500", price: 60, img: "https://tse4.mm.bing.net/th/id/OIP.1W3BzT8Iq9AwiOYnpfrCVQHaHa?pid=Api&P=0&h=180", description: "Metformin tablet for managing Type 2 diabetes.", usage: "Take as prescribed by doctor, usually with meals.", sideEffects: "May cause stomach upset, diarrhea. Take with food.", requires_prescription: true },
    { id: 21, name: "Telma 40", price: 190, img: "https://tse3.mm.bing.net/th/id/OIP.cSR09-JZa9VV6Hj7xHialwHaHa?pid=Api&P=0&h=180", description: "Telmisartan for high blood pressure management.", usage: "Take 1 tablet daily at the same time.", sideEffects: "May cause dizziness, especially when starting.", requires_prescription: true },
    { id: 22, name: "Augmentin 625", price: 205, img: "https://tse1.mm.bing.net/th/id/OIP.8ZQseMYG5DsnM4oCOTBr6AHaEE?pid=Api&P=0&h=180", description: "Broad-spectrum antibiotic combining Amoxicillin and Clavulanate.", usage: "Take as prescribed. Complete the full antibiotic course.", sideEffects: "May cause diarrhea, nausea, or skin rash.", requires_prescription: true },
    { id: 23, name: "Aricep 5mg", price: 800, img: "https://tse1.mm.bing.net/th/id/OIP.d37gYFg0sG_ROVVgQE5BsAHaEK?pid=Api&P=0&h=180", description: "Donepezil tablet for Alzheimer's disease management.", usage: "Take 1 tablet daily at bedtime as prescribed.", sideEffects: "May cause nausea, diarrhea, or sleep problems.", requires_prescription: true },
    { id: 24, name: "Atorva 10", price: 120, img: "https://tse3.mm.bing.net/th/id/OIP.vQ-HEy4O1y7wkQtUjLKOrQHaDH?pid=Api&P=0&h=180", description: "Atorvastatin for lowering cholesterol levels.", usage: "Take 1 tablet daily, preferably at night.", sideEffects: "May cause muscle pain or weakness. Report to doctor.", requires_prescription: true },
    { id: 25, name: "Thyronorm 50", price: 175, img: "https://tse4.mm.bing.net/th/id/OIP.UhtF03pSYOhRHkrCMfpHpAHaHa?pid=Api&P=0&h=180", description: "Levothyroxine for hypothyroidism treatment.", usage: "Take on empty stomach, 30 minutes before breakfast.", sideEffects: "Overdose may cause palpitations, weight loss.", requires_prescription: true },
    { id: 26, name: "L-Cyzine", price: 50, img: "https://tse2.mm.bing.net/th/id/OIP.DOw8KeKSAtCKWFHek9zxUgHaHa?pid=Api&P=0&h=180", description: "Levocetirizine antihistamine for allergies and cold symptoms.", usage: "Take 1 tablet daily in the evening.", sideEffects: "May cause mild drowsiness or dry mouth.", requires_prescription: false },
    { id: 27, name: "B-Complex", price: 35, img: "https://tse2.mm.bing.net/th/id/OIP.ZlyfA2wiDm4nC1lJr_Ce4AHaH5?pid=Api&P=0&h=180", description: "Essential B vitamins supplement for energy and nerve health.", usage: "Take 1 tablet daily after meals.", sideEffects: "Generally safe. May turn urine bright yellow.", requires_prescription: false },
    { id: 28, name: "Nurokind LC", price: 210, img: "https://tse3.mm.bing.net/th/id/OIP.4bXDI6JgI8RjBsH2Hn3FtAHaHa?pid=Api&P=0&h=180", description: "Nerve health supplement with Methylcobalamin and Alpha Lipoic Acid.", usage: "Take 1 tablet daily or as prescribed.", sideEffects: "Rare side effects. Generally well tolerated.", requires_prescription: false },
    { id: 29, name: "Urimax 0.2", price: 450, img: "https://tse2.mm.bing.net/th/id/OIP.2gaScSYG7rMs4EYClfiULwHaHH?pid=Api&P=0&h=180", description: "Tamsulosin for benign prostatic hyperplasia (enlarged prostate).", usage: "Take 1 capsule daily after meals.", sideEffects: "May cause dizziness or ejaculation problems.", requires_prescription: true },
    { id: 30, name: "Electral Powder", price: 20, img: "https://tse1.mm.bing.net/th/id/OIP.6Y8XJWexHRF735rRO6DgZQHaHh?pid=Api&P=0&h=180", description: "Oral rehydration salts for treating dehydration and diarrhea.", usage: "Dissolve 1 sachet in 1 liter of water. Sip frequently.", sideEffects: "Safe when used as directed. Do not add sugar.", requires_prescription: false }
];

const labTests = [
    { name: "Full Body Checkup", price: 1999, img: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=400&h=400&fit=crop", description: "Comprehensive health screening including 70+ parameters.", usage: "Fasting for 10-12 hours required. Reports in 24-48 hours.", sideEffects: "Includes blood, urine, and vital organ tests." },
    { name: "Diabetes Screening", price: 499, img: "https://images.unsplash.com/photo-1593491034932-844ab981ed7c?w=400&h=400&fit=crop", description: "Complete diabetes profile including HbA1c and glucose levels.", usage: "Fasting for 8-10 hours. Avoid sugary foods before test.", sideEffects: "Includes Fasting Blood Sugar, PP Sugar, HbA1c." },
    { name: "COVID-19 RT-PCR", price: 700, img: "https://images.unsplash.com/photo-1584483766114-2cea6facdf57?w=400&h=400&fit=crop", description: "Gold standard test for detecting active COVID-19 infection.", usage: "Nasal/throat swab collection. No fasting required.", sideEffects: "Results available within 24 hours." },
    { name: "Thyroid Profile", price: 550, img: "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop", description: "Complete thyroid function test including T3, T4, and TSH.", usage: "No fasting required. Best done in morning.", sideEffects: "Helps diagnose hypo/hyperthyroidism." },
    { name: "Heart Health Test", price: 1200, img: "https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop", description: "Cardiac risk assessment with lipid profile and ECG.", usage: "12 hour fasting required for lipid profile.", sideEffects: "Includes Cholesterol, Triglycerides, ECG." },
    { name: "Liver Function Test", price: 800, img: "https://images.unsplash.com/photo-1582719471384-894fbb16e074?w=400&h=400&fit=crop", description: "Evaluates liver health through enzyme and protein levels.", usage: "Fasting for 8-10 hours recommended.", sideEffects: "Includes SGOT, SGPT, Bilirubin, Albumin." },
    { name: "Vitamin D Deficiency", price: 1100, img: "https://images.unsplash.com/photo-1585435557343-3b092031a831?w=400&h=400&fit=crop", description: "Measures Vitamin D levels in blood for bone health assessment.", usage: "No fasting required. Can be done anytime.", sideEffects: "Helps identify deficiency causing fatigue, bone pain." },
    { name: "CBC (Blood Test)", price: 300, img: "https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=400&h=400&fit=crop", description: "Complete Blood Count measuring RBC, WBC, platelets, and hemoglobin.", usage: "No fasting required. Quick sample collection.", sideEffects: "Basic test for infections, anemia, immunity." },
    { name: "Kidney Profile", price: 950, img: "https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop", description: "Comprehensive kidney function evaluation.", usage: "Fasting for 8-10 hours recommended.", sideEffects: "Includes Creatinine, BUN, Uric Acid, Electrolytes." },
    { name: "Bone Health Scan", price: 2500, img: "https://images.unsplash.com/photo-1530497610245-94d3c16cda28?w=400&h=400&fit=crop", description: "DEXA scan for bone density and osteoporosis screening.", usage: "No fasting required. Avoid calcium supplements before.", sideEffects: "Non-invasive scan. Results same day." },
    
    // Additional lab tests
    { name: "Blood Pressure Check", price: 150, img: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=400&h=400&fit=crop", description: "Quick blood pressure monitoring for hypertension screening.", usage: "No preparation required. Avoid caffeine 1 hour before.", sideEffects: "Non-invasive test. Instant results." },
    { name: "Vitamin B12 Test", price: 650, img: "https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop", description: "Tests for Vitamin B12 deficiency causing fatigue and weakness.", usage: "No fasting required. Morning sample preferred.", sideEffects: "Quick blood draw. Results in 24 hours." },
    { name: "Iron Deficiency Panel", price: 750, img: "https://images.unsplash.com/photo-1617634667039-8861573c6e39?w=400&h=400&fit=crop", description: "Complete iron profile including serum iron, TIBC, and ferritin.", usage: "Fasting for 8-10 hours recommended.", sideEffects: "Tests for anemia and iron storage." },
    { name: "Cancer Markers (Basic)", price: 2200, img: "https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop", description: "Basic tumor marker screening for early cancer detection.", usage: "No fasting required. Morning preferred.", sideEffects: "Includes CEA, AFP, PSA (for men), CA 125 (for women)." },
    { name: "Allergy Test Panel", price: 3500, img: "https://images.unsplash.com/photo-1556742502-ec7c0e9f34b1?w=400&h=400&fit=crop", description: "Tests for 50+ common allergens including food and environmental.", usage: "No fasting required. Avoid antihistamines 3 days before.", sideEffects: "Blood test. No skin pricking. Results in 3-5 days." },
    { name: "Hepatitis Profile", price: 950, img: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=400&h=400&fit=crop", description: "Comprehensive screening for Hepatitis A, B, and C.", usage: "No fasting required. Standard blood collection.", sideEffects: "Important for health screening and travel." },
    { name: "Pregnancy Test (Beta HCG)", price: 350, img: "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop", description: "Accurate pregnancy detection through blood test.", usage: "No fasting required. Can be done anytime.", sideEffects: "More accurate than urine test. Results same day." },
    { name: "Alcohol Liver Damage", price: 1350, img: "https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop", description: "Specialized liver function tests for alcohol-related damage.", usage: "Fasting for 12 hours required.", sideEffects: "Includes GGT, bile acids, and liver enzymes." },
    { name: "Male Hormone Panel", price: 1800, img: "https://images.unsplash.com/photo-1612277795421-9bc7706a4a34?w=400&h=400&fit=crop", description: "Complete male hormone profile including testosterone.", usage: "Morning sample preferred (8-10 AM).", sideEffects: "Includes testosterone, LH, FSH, SHBG." },
    { name: "Female Hormone Panel", price: 1900, img: "https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop", description: "Comprehensive female hormone screening for PCOS, menopause.", usage: "Specific cycle day may be required.", sideEffects: "Includes estrogen, progesterone, LH, FSH." },
    { name: "Drug Screening Test", price: 850, img: "https://images.unsplash.com/photo-1582719471384-894fbb16e074?w=400&h=400&fit=crop", description: "Pre-employment or medical drug screening panel.", usage: "No fasting required. Valid ID required.", sideEffects: "Confidential results. Multiple drug detection." },
    { name: "Arthritis Panel", price: 1450, img: "https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=400&h=400&fit=crop", description: "Tests for rheumatoid arthritis, gout, and joint inflammation.", usage: "No fasting required. Morning sample preferred.", sideEffects: "Includes RF, Anti-CCP, ESR, CRP, Uric acid." },
    { name: "Eye Health Checkup", price: 1200, img: "https://images.unsplash.com/photo-1559757175-7cb057fba93c?w=400&h=400&fit=crop", description: "Comprehensive eye examination with retinal screening.", usage: "No preparation needed. May include eye drops.", sideEffects: "Vision test, pressure check, retinal exam." },
    { name: "Lung Function Test", price: 950, img: "https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?w=400&h=400&fit=crop", description: "Pulmonary function test for breathing and lung capacity.", usage: "Avoid smoking 6 hours before test.", sideEffects: "Non-invasive breathing test. Takes 30-45 minutes." },
    { name: "Stress Hormone Test", price: 1150, img: "https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=400&h=400&fit=crop", description: "Cortisol levels to assess stress and adrenal function.", usage: "Morning sample (8-9 AM) preferred.", sideEffects: "Helps diagnose chronic stress, fatigue." }
];

let cartCount = 0;
let cart = [];
let currentUser = null;
const DELIVERY_CHARGE = 50;
let checkoutTotals = { subtotal: 0, delivery: DELIVERY_CHARGE, total: 0 };

// API Helper Functions
async function apiCall(endpoint, method = 'GET', data = null) {
    try {
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
            }
        };
        
        if (data) {
            options.body = JSON.stringify(data);
        }
        
        const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(result.error || 'API request failed');
        }
        
        return result;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// Cart Functions
function openCart() {
    document.getElementById('cart-sidebar').classList.add('open');
    document.getElementById('cart-overlay').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeCart() {
    document.getElementById('cart-sidebar').classList.remove('open');
    document.getElementById('cart-overlay').classList.remove('open');
    document.body.style.overflow = 'auto';
}

function updateCartDisplay() {
    const cartItemsEl = document.getElementById('cart-items');
    const cartTotalEl = document.getElementById('cart-total');
    
    if (cart.length === 0) {
        cartItemsEl.innerHTML = '<p class="empty-cart">Your cart is empty</p>';
        cartTotalEl.textContent = '₹0';
    } else {
        cartItemsEl.innerHTML = cart.map((item, index) => `
            <div class="cart-item">
                <img src="${item.img}" alt="${item.name}">
                <div class="cart-item-details">
                    <h4>${item.name}</h4>
                    <p class="cart-item-price">₹${item.price} × ${item.quantity}</p>
                    <p class="cart-item-total">Subtotal: ₹${(item.price * item.quantity).toFixed(2)}</p>
                    <div class="cart-qty-controls">
                        <button class="qty-adjust-btn" onclick="decreaseCartQuantity(${index})" title="Decrease quantity">−</button>
                        <span class="qty-display">${item.quantity}</span>
                        <button class="qty-adjust-btn" onclick="increaseCartQuantity(${index}, ${item.stock_quantity || 100})" title="Increase quantity">+</button>
                    </div>
                </div>
                <button class="remove-item" onclick="removeFromCart(${index})"><i class="fas fa-trash"></i></button>
            </div>
        `).join('');
        
        const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        cartTotalEl.textContent = '₹' + total.toFixed(2);
    }
}

function removeFromCart(index) {
    cart.splice(index, 1);
    cartCount = cart.length;
    updateCartCount();
    updateCartDisplay();
}

function increaseCartQuantity(index, maxStock) {
    const item = cart[index];
    item.quantity += 1;
    updateCartDisplay();
}

function decreaseCartQuantity(index) {
    const item = cart[index];
    if (item.quantity > 1) {
        item.quantity -= 1;
        updateCartDisplay();
    } else {
        removeFromCart(index);
    }
}

function updateCartCount() {
    const cartLabels = document.querySelectorAll('.action-item span, .mobile-cart-btn span');
    cartLabels.forEach(label => {
        if(label.innerText.includes("Cart")) label.innerText = `Cart (${cartCount})`;
    });
}

// // Initialize Content
// async function loadContent() {
//     try {
//         // Fetch medicines from API
//         const response = await apiCall('/medicines');
//         const apiMedicines = response.medicines || [];
        
//         // Merge API medicines with default data (API medicines take priority)
//         const combinedMedicines = [
//             ...apiMedicines.map(m => ({
//                 id: m.id, 
//                 name: m.name, 
//                 price: m.price, 
//                 img: m.img || 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&h=400&fit=crop',
//                 description: m.description || '',
//                 usage: m.usage || '',
//                 sideEffects: m.side_effects || '',
//                 requires_prescription: m.requires_prescription || false,
//                 category: m.category || 'General',
//                 stock_quantity: m.stock_quantity || 0,
//                 rating: m.rating || 4.0
//             })),
//             ...medicineData.filter(m => !apiMedicines.find(am => am.id === m.id))
//         ];
        
//         const homeEl = document.getElementById('home-products');
//         const allMedEl = document.getElementById('all-medicines');
//         const labEl = document.getElementById('lab-test-grid');

//         if(homeEl) homeEl.innerHTML = combinedMedicines.slice(0, 4).map(m => createProductCard(m)).join('');
//         if(allMedEl) allMedEl.innerHTML = combinedMedicines.map(m => createProductCard(m)).join('');
//         if(labEl) labEl.innerHTML = labTests.map(t => createProductCard(t, "Book Test")).join('');
        
//         // Update global medicineData for search functionality
//         window.globalMedicines = combinedMedicines;
        
//         // Initialize BST for efficient search
//         initializeMedicineBST(combinedMedicines);
//     } catch (error) {
//         console.error('Error loading medicines:', error);
//         // Fallback to default data if API fails
//         const homeEl = document.getElementById('home-products');
//         const allMedEl = document.getElementById('all-medicines');
//         const labEl = document.getElementById('lab-test-grid');

//         if(homeEl) homeEl.innerHTML = medicineData.slice(0, 4).map(m => createProductCard(m)).join('');
//         if(allMedEl) allMedEl.innerHTML = medicineData.map(m => createProductCard(m)).join('');
//         if(labEl) labEl.innerHTML = labTests.map(t => createProductCard(t, "Book Test")).join('');
        
//         window.globalMedicines = medicineData;
        
//         // Initialize BST with fallback data
//         initializeMedicineBST(medicineData);
//     }
// }
async function loadContent() {
    try {
        // ... (API calling logic remains the same)
        const combinedMedicines = [...medicineData]; // Simplified for this example

        const homeEl = document.getElementById('home-products');
        const allMedEl = document.getElementById('all-medicines');
        const labEl = document.getElementById('lab-test-grid');

        // Use a DocumentFragment for faster DOM rendering
        if(homeEl) homeEl.innerHTML = combinedMedicines.slice(0, 4).map(m => createProductCard(m)).join('');
        if(allMedEl) allMedEl.innerHTML = combinedMedicines.map(m => createProductCard(m)).join('');
        if(labEl) labEl.innerHTML = labTests.map(t => createProductCard(t, "Book Test")).join('');
        
        window.globalMedicines = combinedMedicines;
        initializeMedicineBST(combinedMedicines);
    } catch (error) {
        console.error('Error loading medicines:', error);
    }
}
// Listen for storage events (e.g., admin tab added a new medicine)
window.addEventListener('storage', function(e) {
    if (e.key === 'med_added') {
        try { loadContent(); } catch (err) { console.warn('Failed to reload medicines on storage event', err); }
    }
});

// Also refresh when window gains focus (in case localStorage change happened while unfocused)
window.addEventListener('focus', function() {
    try { loadContent(); } catch (err) { /* ignore */ }
});

function createProductCard(item, btnText = "Add to Cart") {
    return `
        <div class="col-12 col-sm-6 col-md-4 col-lg-3">
            <div class="medicine-card" onclick="showProductDetails('${item.name}')">
                <img src="${item.img}" alt="${item.name}">
                <h4>${item.name}</h4>
                <p class="price-tag">₹${item.price}</p>
                <button class="add-btn" onclick="event.stopPropagation(); addToCart('${item.name}')">${btnText}</button>
            </div>
        </div>
    `;
}

// Product Details Modal
function showProductDetails(name) {
    const medicines = window.globalMedicines || medicineData;
    const medicine = medicines.find(m => m.name === name);
    const labTest = labTests.find(t => t.name === name);
    const item = medicine || labTest;
    const isLabTest = !!labTest;
    
    if (item) {
        const modal = document.getElementById('product-modal');
        document.getElementById('modal-img').src = item.img;
        document.getElementById('modal-name').textContent = item.name;
        document.getElementById('modal-price').textContent = '₹' + item.price;
        document.getElementById('modal-description').textContent = item.description || 'No description available.';
        document.getElementById('modal-usage').textContent = item.usage || 'Consult doctor for usage.';
        
        // Hide side effects section for lab tests
        const sideEffectsSection = document.getElementById('modal-side-effects').closest('.modal-section');
        if (isLabTest) {
            sideEffectsSection.style.display = 'none';
        } else {
            sideEffectsSection.style.display = 'block';
            document.getElementById('modal-side-effects').textContent = item.sideEffects || 'No known side effects.';
        }
        
        // Hide quantity section for all products (medicines and lab tests)
        const qtySection = document.querySelector('.quantity-selector').closest('.modal-section');
        qtySection.style.display = 'none';
        
        // Set up add to cart button - always use addToCart without quantity selection
        document.getElementById('modal-add-btn').onclick = function() { 
            addToCart(item.name);
        };
        
        modal.classList.add('open');
        document.body.style.overflow = 'hidden';
    }
}

function closeProductModal() {
    document.getElementById('product-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// Auth Modal Functions
function openAuthModal() {
    document.getElementById('auth-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeAuthModal() {
    document.getElementById('auth-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// Forgot Password Modal Functions
let userEmail = '';

// update the dot indicators shown at the top of forgot-password workflow
function updateForgotProgress(step) {
    const dots = document.querySelectorAll('.forgot-progress .progress-step');
    dots.forEach((el, idx) => {
        el.classList.toggle('active', idx < step);
    });
}

function openForgotPasswordModal() {
    closeAuthModal();
    document.getElementById('forgot-password-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
    // Reset to step 1
    document.getElementById('forgot-step-1').style.display = 'block';
    document.getElementById('forgot-step-2').style.display = 'none';
    document.getElementById('forgot-step-3').style.display = 'none';
    // Clear inputs
    document.getElementById('forgot-email').value = '';
    document.getElementById('otp-display').style.display = 'none';
    updateForgotProgress(1);
}

function closeForgotPasswordModal() {
    document.getElementById('forgot-password-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
    // Reset states
    userEmail = '';
}

function maskEmail(email) {
    const [userPart, domain] = email.split('@');
    if (!userPart || !domain) return email;
    const visible = userPart.slice(0, 2);
    const masked = '*'.repeat(Math.max(userPart.length - 2, 1));
    return `${visible}${masked}@${domain}`;
}

async function sendEmailOtpFor(inputId, friendlyTarget, statusId, buttonId) {
    const emailInput = document.getElementById(inputId);
    const statusEl = statusId ? document.getElementById(statusId) : null;
    const buttonEl = buttonId ? document.getElementById(buttonId) : null;
    const email = emailInput.value.trim();
    if (statusEl) statusEl.textContent = '';

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
        showCustomAlert(emailValidation.message, 'error', 'Invalid Email');
        emailInput.focus();
        if (buttonEl) {
            buttonEl.disabled = false;
            buttonEl.textContent = 'Send OTP';
        }
        return;
    }

    try {
        const result = await apiCall('/auth/send-email-otp', 'POST', { email });
        const maskedEmail = maskEmail(email);

        if (result.otp) {
            const otpEl = document.getElementById('generated-otp');
            if (otpEl) otpEl.textContent = result.otp;
        }

        const msg = result.message || `OTP sent to ${maskedEmail} for ${friendlyTarget}.`;
        if (statusEl) statusEl.textContent = msg;
        else showCustomAlert(msg, 'success', 'OTP Sent');
        
        // Start timer for resend button
        if (friendlyTarget === 'login') {
            startLoginResendTimer();
        } else if (friendlyTarget === 'registration') {
            startRegisterResendTimer();
        }
    } catch (error) {
        const msg = 'Failed to send OTP: ' + error.message;
        if (statusEl) statusEl.textContent = msg;
        else showCustomAlert(msg, 'error', 'OTP Error');
        
        // Re-enable button on error
        if (buttonEl) {
            buttonEl.disabled = false;
            buttonEl.textContent = 'Send OTP';
        }
    }
}

async function sendEmailOTP(event) {
    event.preventDefault();
    const email = document.getElementById('forgot-email').value.trim();

    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
        showCustomAlert(emailValidation.message, 'error', 'Invalid Email');
        document.getElementById('forgot-email').focus();
        return false;
    }

    userEmail = email;

    try {
        const result = await apiCall('/auth/send-email-otp', 'POST', { email });

        const maskedEmail = maskEmail(email);
        document.getElementById('display-email').textContent = maskedEmail;

        if (result.otp) {
            document.getElementById('generated-otp').textContent = result.otp;
            document.getElementById('otp-display').style.display = 'block';
        } else {
            document.getElementById('otp-display').style.display = 'none';
        }

        document.getElementById('forgot-step-1').style.display = 'none';
        document.getElementById('forgot-step-2').style.display = 'block';
        document.getElementById('otp-input').value = '';
        document.getElementById('otp-input').focus();
        updateForgotProgress(2);

        // Start the 1-minute timer for resend button
        startResendTimer();

        showCustomAlert('OTP has been sent to your email: ' + maskedEmail, 'success', 'OTP Sent');
    } catch (error) {
        showCustomAlert('Failed to send OTP: ' + error.message, 'error', 'OTP Error');
    }

    return false;
}

async function verifyOTP(event) {
    event.preventDefault();
    const enteredOTP = document.getElementById('otp-input').value.trim();
    
    // Validate OTP format
    if (enteredOTP.length !== 6 || !/^[0-9]{6}$/.test(enteredOTP)) {
        showCustomAlert('Please enter a valid 6-digit OTP.', 'warning', 'Invalid OTP');
        document.getElementById('otp-input').focus();
        return false;
    }
    
    try {
        const result = await apiCall('/auth/verify-email-otp', 'POST', {
            email: userEmail,
            otp: enteredOTP
        });

        if (result.verified) {
            document.getElementById('forgot-step-2').style.display = 'none';
            document.getElementById('forgot-step-3').style.display = 'block';
            document.getElementById('new-password').value = '';
            document.getElementById('confirm-new-password').value = '';
            document.getElementById('new-password').focus();
            updateForgotProgress(3);
            showCustomAlert('OTP verified successfully! Please create a new password.', 'success', 'Verification Successful');
        }
    } catch (error) {
        showCustomAlert('OTP verification failed: ' + error.message, 'error', 'Verification Failed');
        document.getElementById('otp-input').value = '';
        document.getElementById('otp-input').focus();
    }
    
    return false;
}

// Timer state
let resendTimer = null;
let resendTimeRemaining = 0;
let loginResendTimer = null;
let loginResendTimeRemaining = 0;
let registerResendTimer = null;
let registerResendTimeRemaining = 0;

function startResendTimer() {
    const resendBtn = document.getElementById('resend-otp-btn');
    const timerSpan = document.getElementById('resend-timer');
    
    if (!resendBtn || !timerSpan) return;
    
    // Clear any existing timer
    if (resendTimer) {
        clearInterval(resendTimer);
    }
    
    // Set timer to 60 seconds
    resendTimeRemaining = 60;
    resendBtn.disabled = true;
    timerSpan.textContent = `(${resendTimeRemaining}s)`;
    
    // Update timer every second
    resendTimer = setInterval(() => {
        resendTimeRemaining--;
        timerSpan.textContent = `(${resendTimeRemaining}s)`;
        
        if (resendTimeRemaining <= 0) {
            clearInterval(resendTimer);
            resendTimer = null;
            resendBtn.disabled = false;
            timerSpan.textContent = '';
        }
    }, 1000);
}

function startLoginResendTimer() {
    const sendBtn = document.getElementById('login-otp-btn');
    const resendBtn = document.getElementById('login-resend-otp-btn');
    const timerSpan = document.getElementById('login-resend-timer');
    
    if (!resendBtn || !timerSpan) return;
    
    // Keep send button disabled
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.textContent = 'OTP Sent';
    }
    
    resendBtn.style.display = 'inline-flex';
    
    // Clear any existing timer
    if (loginResendTimer) {
        clearInterval(loginResendTimer);
    }
    
    // Set timer to 60 seconds
    loginResendTimeRemaining = 60;
    resendBtn.disabled = true;
    timerSpan.textContent = `(${loginResendTimeRemaining}s)`;
    
    // Update timer every second
    loginResendTimer = setInterval(() => {
        loginResendTimeRemaining--;
        timerSpan.textContent = `(${loginResendTimeRemaining}s)`;
        
        if (loginResendTimeRemaining <= 0) {
            clearInterval(loginResendTimer);
            loginResendTimer = null;
            resendBtn.disabled = false;
            timerSpan.textContent = '';
        }
    }, 1000);
}

function startRegisterResendTimer() {
    const resendBtn = document.getElementById('register-resend-otp-btn');
    const timerSpan = document.getElementById('register-resend-timer');
    
    if (!resendBtn || !timerSpan) return;
    
    resendBtn.style.display = 'inline-flex';
    
    // Clear any existing timer
    if (registerResendTimer) {
        clearInterval(registerResendTimer);
    }
    
    // Set timer to 60 seconds
    registerResendTimeRemaining = 60;
    resendBtn.disabled = true;
    timerSpan.textContent = `(${registerResendTimeRemaining}s)`;
    
    // Update timer every second
    registerResendTimer = setInterval(() => {
        registerResendTimeRemaining--;
        timerSpan.textContent = `(${registerResendTimeRemaining}s)`;
        
        if (registerResendTimeRemaining <= 0) {
            clearInterval(registerResendTimer);
            registerResendTimer = null;
            resendBtn.disabled = false;
            timerSpan.textContent = '';
        }
    }, 1000);
}

async function resendOTPWithTimer() {
    if (!userEmail) {
        showCustomAlert('Please enter your email first.', 'warning', 'Email Required');
        return false;
    }
    
    try {
        const result = await apiCall('/auth/send-email-otp', 'POST', { email: userEmail });

        if (result.otp) {
            document.getElementById('generated-otp').textContent = result.otp;
            document.getElementById('otp-display').style.display = 'block';
        }

        document.getElementById('otp-input').value = '';
        document.getElementById('otp-input').focus();

        const maskedEmail = maskEmail(userEmail);
        showCustomAlert('New OTP has been sent to ' + maskedEmail, 'success', 'OTP Sent');
        
        // Start the 1-minute timer
        startResendTimer();
    } catch (error) {
        showCustomAlert('Failed to resend OTP: ' + error.message, 'error', 'Resend Failed');
    }
    
    return false;
}

async function resendOTP() {
    return resendOTPWithTimer();
}

async function resendLoginOTP() {
    const email = document.getElementById('login-email').value.trim();
    
    if (!email) {
        showCustomAlert('Please enter your email first.', 'warning', 'Email Required');
        return false;
    }
    
    try {
        const result = await apiCall('/auth/send-email-otp', 'POST', { email });
        const maskedEmail = maskEmail(email);
        
        const statusEl = document.getElementById('login-otp-status');
        if (statusEl) {
            statusEl.textContent = `New OTP sent to ${maskedEmail}`;
        }
        
        showCustomAlert('New OTP has been sent to ' + maskedEmail, 'success', 'OTP Sent');
        
        // Start the 1-minute timer
        startLoginResendTimer();
    } catch (error) {
        showCustomAlert('Failed to resend OTP: ' + error.message, 'error', 'Resend Failed');
    }
    
    return false;
}

async function resendRegisterOTP() {
    const email = document.getElementById('register-email').value.trim();
    
    if (!email) {
        showCustomAlert('Please enter your email first.', 'warning', 'Email Required');
        return false;
    }
    
    try {
        const result = await apiCall('/auth/send-email-otp', 'POST', { email });
        const maskedEmail = maskEmail(email);
        
        const statusEl = document.getElementById('register-otp-status');
        if (statusEl) {
            statusEl.textContent = `New OTP sent to ${maskedEmail}`;
        }
        
        showCustomAlert('New OTP has been sent to ' + maskedEmail, 'success', 'OTP Sent');
        
        // Start the 1-minute timer
        startRegisterResendTimer();
    } catch (error) {
        showCustomAlert('Failed to resend OTP: ' + error.message, 'error', 'Resend Failed');
    }
    
    return false;
}

function changeEmail() {
    event.preventDefault();
    document.getElementById('forgot-step-2').style.display = 'none';
    document.getElementById('forgot-step-1').style.display = 'block';
    document.getElementById('forgot-email').focus();
    document.getElementById('otp-display').style.display = 'none';
    updateForgotProgress(1);
    return false;
}

async function resetPassword(event) {
    event.preventDefault();
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-new-password').value;
    
    // Validate password
    if (newPassword.length < 6) {
        showCustomAlert('Password must be at least 6 characters long.', 'warning', 'Weak Password');
        document.getElementById('new-password').focus();
        return false;
    }
    
    // Check if passwords match
    if (newPassword !== confirmPassword) {
        showCustomAlert('Passwords do not match. Please try again.', 'warning', 'Password Mismatch');
        document.getElementById('confirm-new-password').focus();
        return false;
    }
    
    try {
        await apiCall('/auth/reset-password-email', 'POST', {
            email: userEmail,
            new_password: newPassword
        });

        showCustomAlert('Password reset successful! You can now login with your new password.', 'success', 'Password Reset');
        closeForgotPasswordModal();
        openAuthModal();
    } catch (error) {
        showCustomAlert('Password reset failed: ' + error.message, 'error', 'Reset Failed');
    }
    
    return false;
}

function backToLogin() {
    event.preventDefault();
    closeForgotPasswordModal();
    openAuthModal();
    return false;
}

// Terms & Conditions Modal Functions
function openTermsModal() {
    document.getElementById('terms-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeTermsModal() {
    document.getElementById('terms-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

function showAuthTab(tab) {
    // Update tabs
    document.getElementById('login-tab').classList.remove('active');
    document.getElementById('register-tab').classList.remove('active');
    document.getElementById(tab + '-tab').classList.add('active');
    
    // Update forms
    document.getElementById('login-form').classList.remove('active');
    document.getElementById('register-form').classList.remove('active');
    document.getElementById(tab + '-form').classList.add('active');
}

function validateEmail(email) {
    // Basic format validation
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email)) {
        return { valid: false, message: 'Please enter a valid email address (e.g., example@domain.com)' };
    }
    
    // Extract domain from email
    const domain = email.split('@')[1].toLowerCase();
    
    // Common valid domains
    const validDomains = [
        'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com',
        'icloud.com', 'aol.com', 'mail.com', 'protonmail.com', 'zoho.com',
        'ymail.com', 'msn.com', 'rediffmail.com', 'inbox.com', 'gmx.com',
        'yahoo.in', 'yahoo.co.in', 'hotmail.co.uk', 'outlook.in',
        'gmail.co.in', 'live.in', 'rediff.com'
    ];
    
    // Common domain typos and their corrections
    const domainTypos = {
        'gmil.com': 'gmail.com',
        'gmal.com': 'gmail.com',
        'gmaill.com': 'gmail.com',
        'gamil.com': 'gmail.com',
        'gnail.com': 'gmail.com',
        'gmail.co': 'gmail.com',
        'gmail.cm': 'gmail.com',
        'gmail.om': 'gmail.com',
        'gmail.con': 'gmail.com',
        'gmail.cpm': 'gmail.com',
        'gmai.com': 'gmail.com',
        'gmailcom': 'gmail.com',
        'mail.com': 'gmail.com',
        'mai.com': 'gmail.com',
        'gmaul.com': 'gmail.com',
        'gmali.com': 'gmail.com',
        'gemail.com': 'gmail.com',
        'gimail.com': 'gmail.com',
        'yahooo.com': 'yahoo.com',
        'yaho.com': 'yahoo.com',
        'yahho.com': 'yahoo.com',
        'yahoo.co': 'yahoo.com',
        'yahoo.cm': 'yahoo.com',
        'yahoo.con': 'yahoo.com',
        'yhaoo.com': 'yahoo.com',
        'yhoo.com': 'yahoo.com',
        'yaoo.com': 'yahoo.com',
        'hotmal.com': 'hotmail.com',
        'hotmil.com': 'hotmail.com',
        'hotmai.com': 'hotmail.com',
        'hotmail.co': 'hotmail.com',
        'hotmail.cm': 'hotmail.com',
        'hotmail.con': 'hotmail.com',
        'hitmail.com': 'hotmail.com',
        'homail.com': 'hotmail.com',
        'outllok.com': 'outlook.com',
        'outlok.com': 'outlook.com',
        'outook.com': 'outlook.com',
        'outlook.co': 'outlook.com',
        'outlook.cm': 'outlook.com',
        'outlook.con': 'outlook.com',
        'outlookcom': 'outlook.com',
        'redifmail.com': 'rediffmail.com',
        'rediffmal.com': 'rediffmail.com',
        'reddifmail.com': 'rediffmail.com',
        'rediffmail.co': 'rediffmail.com'
    };
    
    // Check for typos
    if (domainTypos[domain]) {
        return { 
            valid: false, 
            message: `Did you mean "${email.split('@')[0]}@${domainTypos[domain]}"? Please check your email domain.`
        };
    }
    
    // Check if domain has valid TLD
    const tld = domain.split('.').pop();
    const validTLDs = ['com', 'in', 'org', 'net', 'edu', 'gov', 'co', 'io', 'info', 'biz', 'us', 'uk', 'ca', 'au', 'de', 'fr', 'jp'];
    
    if (!validTLDs.includes(tld) && !domain.includes('.co.')) {
        return { valid: false, message: 'Please enter a valid email domain.' };
    }
    
    // Check domain has at least one dot and valid structure
    const domainParts = domain.split('.');
    if (domainParts.length < 2 || domainParts.some(part => part.length < 2)) {
        return { valid: false, message: 'Please enter a valid email domain.' };
    }
    
    return { valid: true, message: '' };
}

async function handleLogin(event) {
    event.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    
    // Email validation
    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
        showCustomAlert(emailValidation.message, 'error', 'Invalid Email');
        document.getElementById('login-email').focus();
        return false;
    }
    
    // Password validation
    if (password.length < 6) {
        showCustomAlert('Password must be at least 6 characters long.', 'warning', 'Invalid Password');
        document.getElementById('login-password').focus();
        return false;
    }
    
    try {
        const result = await apiCall('/users/login', 'POST', { identifier: email, password });
        currentUser = { id: result.user_id, name: result.name, email: email };
        localStorage.setItem('user_id', result.user_id);
        localStorage.setItem('user_name', result.name);
        localStorage.setItem('user_email', email);
        showCustomAlert('Login successful! Welcome back, ' + result.name + '!', 'success', 'Welcome Back');
        closeAuthModal();
        updateUserUI(result.name);
        return false;
    } catch (error) {
        showCustomAlert('Login failed: ' + error.message, 'error', 'Login Failed');
        return false;
    }
}

function sendLoginOTP(event) {
    event?.preventDefault();
    const button = document.getElementById('login-otp-btn');
    const email = document.getElementById('login-email').value.trim();
    
    if (!email) {
        showCustomAlert('Please enter your email first.', 'warning', 'Email Required');
        return;
    }
    
    // Disable button immediately
    button.disabled = true;
    button.textContent = 'Sending...';
    
    sendEmailOtpFor('login-email', 'login', 'login-otp-status', 'login-otp-btn');
}

async function handleRegister(event) {
    event.preventDefault();
    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const phone = document.getElementById('register-phone').value.trim();
    const password = document.getElementById('register-password').value;
    const confirmPassword = document.getElementById('register-confirm-password').value;
    const otp = document.getElementById('register-otp').value.trim();
    
    // Name validation
    if (name.length < 2) {
        showCustomAlert('Please enter a valid name (at least 2 characters).', 'warning', 'Invalid Name');
        document.getElementById('register-name').focus();
        return false;
    }
    
    // Email validation
    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
        showCustomAlert(emailValidation.message, 'error', 'Invalid Email');
        document.getElementById('register-email').focus();
        return false;
    }
    
    // Phone validation
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(phone)) {
        showCustomAlert('Please enter a valid 10-digit phone number.', 'warning', 'Invalid Phone');
        document.getElementById('register-phone').focus();
        return false;
    }
    
    // Password validation
    if (password.length < 6) {
        showCustomAlert('Password must be at least 6 characters long.', 'warning', 'Weak Password');
        document.getElementById('register-password').focus();
        return false;
    }
    
    // Password match validation
    if (password !== confirmPassword) {
        showCustomAlert('Passwords do not match. Please try again.', 'warning', 'Password Mismatch');
        document.getElementById('register-confirm-password').focus();
        return false;
    }

    if (!/^[0-9]{6}$/.test(otp)) {
        showCustomAlert('Please enter the 6-digit OTP sent to your email.', 'warning', 'OTP Required');
        document.getElementById('register-otp').focus();
        return false;
    }
    
    try {
        const result = await apiCall('/users/register', 'POST', { name, email, phone, password, otp });
        currentUser = { id: result.user_id, name, email };
        localStorage.setItem('user_id', result.user_id);
        localStorage.setItem('user_name', name);
        localStorage.setItem('user_email', email);
        showCustomAlert('Registration successful! Welcome to EzyHeal, ' + name + '!', 'success', 'Welcome to EzyHeal');
        closeAuthModal();
        updateUserUI(email);
        return false;
    } catch (error) {
        showCustomAlert('Registration failed: ' + error.message, 'error', 'Registration Failed');
        return false;
    }
}

function sendRegisterOTP(event) {
    event?.preventDefault();
    sendEmailOtpFor('register-email', 'registration', 'register-otp-status', 'register-otp-btn');
}

function updateUserUI(email) {
    const username = currentUser?.name || email.split('@')[0];
    
    // Update desktop profile button
    const desktopBtn = document.getElementById('user-profile-btn');
    if (desktopBtn) {
        desktopBtn.innerHTML = '<i class="fas fa-user-circle"></i> ' + username + ' <i class="fas fa-chevron-down"></i>';
        desktopBtn.onclick = function() { toggleProfileDropdown('profile-dropdown'); };
    }
    
    // Update mobile profile button
    const mobileBtn = document.getElementById('mobile-user-profile-btn');
    if (mobileBtn) {
        mobileBtn.innerHTML = '<i class="fas fa-user-circle"></i> ' + username + ' <i class="fas fa-chevron-down"></i>';
        mobileBtn.onclick = function() { toggleProfileDropdown('mobile-profile-dropdown'); };
    }
}

function toggleProfileDropdown(dropdownId) {
    const dropdown = document.getElementById(dropdownId);
    const isVisible = dropdown.style.display === 'block';
    
    // Close all dropdowns first
    document.querySelectorAll('.profile-dropdown').forEach(d => d.style.display = 'none');
    
    // Toggle the clicked dropdown
    dropdown.style.display = isVisible ? 'none' : 'block';
}

// Close dropdown when clicking outside
document.addEventListener('click', function(event) {
    if (!event.target.closest('.action-item') && !event.target.closest('.profile-dropdown')) {
        document.querySelectorAll('.profile-dropdown').forEach(d => d.style.display = 'none');
    }
});

function showUserDetails() {
    if (!currentUser) {
        showCustomAlert('Please login first.', 'warning', 'Login Required');
        return;
    }
    
    // Close dropdowns
    document.querySelectorAll('.profile-dropdown').forEach(d => d.style.display = 'none');
    
    // Populate user details
    document.getElementById('user-detail-name').textContent = currentUser.name || '-';
    document.getElementById('user-detail-email').textContent = currentUser.email || '-';
    document.getElementById('user-detail-phone').textContent = currentUser.phone || '-';
    
    // Open modal
    const modal = document.getElementById('user-details-modal');
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeUserDetailsModal() {
    const modal = document.getElementById('user-details-modal');
    modal.classList.remove('open');
    document.body.style.overflow = 'auto';
}

function logout() {
    if (confirm('Are you sure you want to logout?')) {
        currentUser = null;
        
        // Clear localStorage
        localStorage.removeItem('user_id');
        localStorage.removeItem('user_name');
        localStorage.removeItem('user_email');
        
        // Also clear any old sessionStorage keys
        sessionStorage.removeItem('userId');
        sessionStorage.removeItem('userName');
        sessionStorage.removeItem('userEmail');
        
        // Reset UI to Sign In state
        const desktopBtn = document.getElementById('user-profile-btn');
        if (desktopBtn) {
            desktopBtn.innerHTML = '<i class="fas fa-user-circle"></i> Sign In';
            desktopBtn.onclick = function() { openAuthModal(); };
        }
        
        const mobileBtn = document.getElementById('mobile-user-profile-btn');
        if (mobileBtn) {
            mobileBtn.innerHTML = '<i class="fas fa-user-circle"></i> Sign In';
            mobileBtn.onclick = function() { openAuthModal(); };
        }
        
        // Hide dropdowns
        document.querySelectorAll('.profile-dropdown').forEach(d => d.style.display = 'none');
        
        // Clear cart
        cart = [];
        cartCount = 0;
        updateCartCount();
        updateCartDisplay();
        
        showCustomAlert('You have been logged out successfully.', 'success', 'Logged Out');
    }
}

// Check if user is already logged in when page loads
function checkUserLoginStatus() {
    const userId = localStorage.getItem('user_id');
    const userName = localStorage.getItem('user_name');
    const userEmail = localStorage.getItem('user_email');
    
    if (userId && userName && userEmail) {
        // User is already logged in - restore session
        currentUser = {
            id: parseInt(userId),
            name: userName,
            email: userEmail
        };
        
        // Update UI to show logged in state
        updateUserUI(userEmail);
        
        // Load user's appointments
        loadMyHospitalAppointments();
    }
}

// Navigation Logic
function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
    
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const activeNav = document.getElementById('nav-' + pageId);
    if(activeNav) activeNav.classList.add('active');

    // Update mobile navigation bar active state
    document.querySelectorAll('.mobile-nav-item').forEach(n => n.classList.remove('active'));
    const activeMobileNav = document.getElementById('mobile-nav-' + pageId);
    if(activeMobileNav) activeMobileNav.classList.add('active');

    // Show/Hide search bar based on page
    const searchSection = document.querySelector('.search-section');
    if (searchSection) {
        if (pageId === 'home' || pageId === 'medicines') {
            searchSection.style.display = 'block';
        } else {
            searchSection.style.display = 'none';
        }
    }

    // Load data based on page
    if(pageId === 'hospital-appointments') {
        loadHospitals();
    } else if(pageId === 'my-hospital-appointments') {
        loadMyHospitalAppointments();
    } else if(pageId === 'lab-tests') {
        loadLabTests();
        loadLabs();
    } else if(pageId === 'my-lab-tests') {
        loadMyLabTests();
    } else if(pageId === 'store-locator') {
        loadLabsForLocator();
    }

    // Close mobile menu on click
    document.getElementById('nav-menu').classList.remove('active');
    // Also hide offcanvas backdrop
    const backdrop = document.getElementById('offcanvas-backdrop');
    if (backdrop) backdrop.classList.remove('show');
    window.scrollTo(0,0);
}

// Mobile Menu Toggle - Offcanvas
function toggleMobileMenu() {
    const menu = document.getElementById('nav-menu');
    const menuToggle = document.querySelector('.menu-toggle');
    let backdrop = document.getElementById('offcanvas-backdrop');
    
    // Create backdrop if it doesn't exist
    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'offcanvas-backdrop';
        backdrop.className = 'offcanvas-backdrop';
        backdrop.onclick = toggleMobileMenu;
        document.body.appendChild(backdrop);
    }
    
    const isOpen = menu.classList.contains('active');
    
    if (!isOpen) {
        // Opening menu
        menu.classList.add('active');
        backdrop.classList.add('show');
        menuToggle.innerHTML = '<i class="fas fa-times"></i>';
        document.body.style.overflow = 'hidden';
    } else {
        // Closing menu
        menu.classList.remove('active');
        backdrop.classList.remove('show');
        menuToggle.innerHTML = '<i class="fas fa-bars"></i>';
        document.body.style.overflow = 'auto';
    }
}

// Close mobile menu when clicking on a nav link
document.addEventListener('DOMContentLoaded', function() {
    const navLinks = document.querySelectorAll('.nav-links a');
    const menu = document.getElementById('nav-menu');
    const menuToggle = document.querySelector('.menu-toggle');
    
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            // Close menu after clicking a link (small delay for smooth animation)
            setTimeout(() => {
                if (menu.classList.contains('active')) {
                    menu.classList.remove('active');
                    const backdrop = document.getElementById('offcanvas-backdrop');
                    if (backdrop) backdrop.classList.remove('show');
                    menuToggle.innerHTML = '<i class="fas fa-bars"></i>';
                    document.body.style.overflow = 'auto';
                }
            }, 150);
        });
    });
    
    // Close menu on escape key press
    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape' && menu.classList.contains('active')) {
            menu.classList.remove('active');
            const backdrop = document.getElementById('offcanvas-backdrop');
            if (backdrop) backdrop.classList.remove('show');
            menuToggle.innerHTML = '<i class="fas fa-bars"></i>';
            document.body.style.overflow = 'auto';
        }
    });
});

// Cart Functionality
function addToCart(name) {
    const medicines = window.globalMedicines || medicineData;
    const medicine = medicines.find(m => m.name === name);
    const labTest = labTests.find(t => t.name === name);
    const item = medicine || labTest;
    
    if (item) {
        cart.push({...item, quantity: 1});
        cartCount = cart.length;
        updateCartCount();
        updateCartDisplay();
        closeProductModal();
        showCustomAlert(`Added ${item.name} to cart`, 'success', 'Added to Cart');
        openCart();
    }
}

function addToCartWithQuantity(name) {
    const medicines = window.globalMedicines || medicineData;
    const medicine = medicines.find(m => m.name === name);
    const labTest = labTests.find(t => t.name === name);
    const item = medicine || labTest;
    
    if (!item) {
        showCustomAlert('Product not found', 'error', 'Error');
        return;
    }
    
    // Get quantity from input
    const qtyInput = document.getElementById('modal-quantity');
    const quantity = parseInt(qtyInput.value) || 1;
    
    // Get available stock
    const availableStock = item.stock_quantity || item.stock || 0;
    
    // Validate quantity against stock
    if (quantity <= 0) {
        showQuantityError('Quantity must be at least 1');
        return;
    }
    
    if (quantity > availableStock) {
        showQuantityError(`Only ${availableStock} units available. Cannot order ${quantity} units.`);
        return;
    }
    
    // Add to cart with quantity
    const cartItem = {
        ...item,
        quantity: quantity,
        addedQuantity: quantity
    };
    
    cart.push(cartItem);
    cartCount = cart.length;
    updateCartCount();
    updateCartDisplay();
    
    // Close modal and show confirmation
    closeProductModal();
    showCustomAlert(`Added ${quantity} unit(s) of ${item.name} to cart`, 'success', 'Added to Cart');
    
    // Open cart
    openCart();
}

function increaseQuantity() {
    const qtyInput = document.getElementById('modal-quantity');
    const maxStock = parseInt(qtyInput.max) || 100;
    const currentQty = parseInt(qtyInput.value) || 1;
    
    if (currentQty < maxStock) {
        qtyInput.value = currentQty + 1;
        clearQuantityError();
    } else {
        showQuantityError(`Cannot exceed available stock of ${maxStock} units`);
    }
}

function decreaseQuantity() {
    const qtyInput = document.getElementById('modal-quantity');
    const currentQty = parseInt(qtyInput.value) || 1;
    
    if (currentQty > 1) {
        qtyInput.value = currentQty - 1;
        clearQuantityError();
    }
}

function clearQuantityError() {
    const errorEl = document.getElementById('qty-error');
    if (errorEl) {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
    }
}

function showQuantityError(message) {
    const errorEl = document.getElementById('qty-error');
    if (errorEl) {
        errorEl.textContent = message;
        errorEl.style.display = 'block';
    }
}

// Search using BST
function searchMedicine() {
    let input = document.getElementById('main-search').value.toLowerCase();
    const medicines = window.globalMedicines || medicineData;
    
    // Initialize BST if not already done
    if (!medicineBST) {
        initializeMedicineBST(medicines);
    }
    
    if (input.length > 0) {
        showPage('medicines');
        // Use BST search for efficient lookup
        const filtered = searchMedicinesBST(input);
        document.getElementById('all-medicines').innerHTML = filtered.length > 0 ? 
            filtered.map(m => createProductCard(m)).join('') : "<p>No results found.</p>";
    }
}

function updateMap(branch) {
    const frame = document.getElementById('map-frame');
    
    // Remove active class from all store cards
    document.querySelectorAll('.store-card').forEach(card => {
        card.classList.remove('active');
    });
    
    // Add active class to clicked store card
    const storeCards = document.querySelectorAll('.store-card');
    if(branch === 'branch1' && storeCards[0]) {
        storeCards[0].classList.add('active');
    } else if(branch === 'branch2' && storeCards[1]) {
        storeCards[1].classList.add('active');
    } else if(branch === 'branch3' && storeCards[2]) {
        storeCards[2].classList.add('active');
    } else if(branch === 'branch4' && storeCards[3]) {
        storeCards[3].classList.add('active');
    }
    
    if(branch === 'branch1') {
        frame.src = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d114064.01869894332!2d75.71960134444005!3d26.88514165689408!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x396c4adf4c57e281%3A0xce1c63a0cf22e09!2sJaipur%2C%20Rajasthan!5e0!3m2!1sen!2sin!4v1700000000000";
    } else if(branch === 'branch2') {
        frame.src = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d224345.83923192776!2d77.06889754725782!3d28.527280343993736!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x390cfd5b347eb62d%3A0x37205b71532ad414!2sNew%20Delhi%2C%20Delhi!5e0!3m2!1sen!2sin!4v1700000000000";
    } else if(branch === 'branch3') {
        frame.src = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3671.8999999999996!2d72.5713!3d23.0225!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x395e848aba5bd449%3A0x4fced29611690ff4!2sAhmedabad%2C%20Gujarat!5e0!3m2!1sen!2sin!4v1700000000000";
    } else if(branch === 'branch4') {
        frame.src = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3888.621299999998!2d77.59700000000001!3d13.040000000000001!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bae15d16aabcccf%3A0x8f0a0d7d5c5a5c5a!2sISKCON%20Cross%20Road%2C%20Bangalore%2C%20Karnataka%20560034!5e0!3m2!1sen!2sin!4v1700000000000";
    }
}

// Checkout Functions
function proceedToCheckout() {
    if (cart.length === 0) {
        showCustomAlert('Your cart is empty!', 'info', 'Empty Cart');
        return;
    }
    
    if (!currentUser) {
        alert('Please login to proceed with checkout.');
        openAuthModal();
        return;
    }
    
    // Show checkout modal with cart items
    openCheckoutModal();
}

function openCheckoutModal() {
    const modal = document.getElementById('checkout-modal');
    const checkoutItemsEl = document.getElementById('checkout-items');
    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const total = subtotal + DELIVERY_CHARGE;
    
    // Check if any item requires prescription
    const hasPrescriptionItem = cart.some(item => item.requires_prescription);
    const prescriptionWarning = document.getElementById('prescription-warning');
    if (prescriptionWarning) {
        prescriptionWarning.style.display = hasPrescriptionItem ? 'block' : 'none';
    }
    
    // Display cart items with prescription badge
    checkoutItemsEl.innerHTML = cart.map(item => `
        <div class="checkout-item">
            <img src="${item.img}" alt="${item.name}">
            <div class="checkout-item-details">
                <h4>${item.name} ${item.requires_prescription ? '<span style="background:#e74c3c;color:white;padding:2px 6px;border-radius:4px;font-size:10px;margin-left:5px;">Rx</span>' : ''}</h4>
                <p class="checkout-item-price">₹${Number(item.price) || 0}</p>
            </div>
        </div>
    `).join('');
    
    // Update totals
    document.getElementById('checkout-subtotal').textContent = '₹' + parseFloat(subtotal.toFixed(2));
    document.getElementById('checkout-total').textContent = '₹' + parseFloat(total.toFixed(2));
    
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeCheckoutModal() {
    const modal = document.getElementById('checkout-modal');
    modal.classList.remove('open');
    document.body.style.overflow = 'auto';
}

function confirmCheckout() {
    const subtotal = cart.reduce((sum, item) => sum + ((parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1)), 0);
    checkoutTotals = {
        subtotal: parseFloat(subtotal.toFixed(2)),
        delivery: DELIVERY_CHARGE,
        total: parseFloat((subtotal + DELIVERY_CHARGE).toFixed(2))
    };
    
    // Move from checkout summary to user details/payment modal
    closeCheckoutModal();
    openOrderDetailsModal();
}

function openOrderDetailsModal() {
    const modal = document.getElementById('order-details-modal');
    
    // Calculate total from cart items - use Number() for absolute safety
    let cartTotal = 0;
    for (let item of cart) {
        const price = Number(item.price) || 0;
        const quantity = Number(item.quantity) || 1;
        cartTotal += price * quantity;
    }
    
    const totalWithDelivery = cartTotal + DELIVERY_CHARGE;
    
    // Always update checkoutTotals with fresh calculation
    checkoutTotals = {
        subtotal: Number(cartTotal.toFixed(2)),
        delivery: DELIVERY_CHARGE,
        total: Number(totalWithDelivery.toFixed(2))
    };
    
    // Get the total amount to display
    const displayTotal = checkoutTotals.total || 0;
    const totalElement = document.getElementById('order-total-amount');
    
    if (totalElement) {
        // Ensure the value is always a valid number
        const numValue = Number(displayTotal) || 0;
        const formattedTotal = numValue.toFixed(2);
        totalElement.textContent = '₹' + formattedTotal;
        totalElement.setAttribute('data-value', numValue);
        console.log('✓ Order total displayed:', '₹' + formattedTotal, '| Cart:', cart.length, 'items | Raw value:', numValue);
    } else {
        console.error('❌ Element order-total-amount not found!');
    }
    
    // Reset form fields
    const form = document.getElementById('order-details-form');
    if (form) form.reset();
    
    // Default payment method to card and show card fields
    document.getElementById('payment-card').checked = true;
    toggleCardDetails(true);
    
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeOrderDetailsModal() {
    const modal = document.getElementById('order-details-modal');
    modal.classList.remove('open');
    document.body.style.overflow = 'auto';
}

function toggleCardDetails(show) {
    const cardSection = document.getElementById('card-details-section');
    cardSection.style.display = show ? 'grid' : 'none';
    ['card-number', 'card-expiry', 'card-cvv'].forEach(id => {
        const field = document.getElementById(id);
        field.required = show;
    });
}

function handlePaymentMethodChange(event) {
    const method = event.target.value;
    toggleCardDetails(method === 'card');
}

async function submitOrderDetails(event) {
    event.preventDefault();
    
    if (!currentUser) {
        showCustomAlert('Please login to proceed with checkout.', 'warning', 'Login Required');
        openAuthModal();
        return;
    }
    
    const firstName = document.getElementById('order-first-name').value.trim();
    const lastName = document.getElementById('order-last-name').value.trim();
    const email = document.getElementById('order-email').value.trim();
    const address = document.getElementById('order-address').value.trim();
    const paymentMethodValue = document.querySelector('input[name="payment-method"]:checked')?.value;
    
    // Map form values to API values
    const paymentMethodMap = {
        'card': 'credit_card',
        'bank': 'debit_card',
        'cod': 'cash'
    };
    const paymentMethod = paymentMethodMap[paymentMethodValue] || paymentMethodValue;
    
    if (!firstName || !lastName || !email || !address || !paymentMethod) {
        showCustomAlert('Please fill all required fields.', 'warning', 'Missing Information');
        return;
    }
    
    let cardNumber = '';
    let expiry = '';
    let cvv = '';
    
    if (paymentMethod === 'card') {
        cardNumber = document.getElementById('card-number').value.replace(/\s+/g, '').trim();
        expiry = document.getElementById('card-expiry').value.trim();
        cvv = document.getElementById('card-cvv').value.trim();
        
        if (!/^\d{16}$/.test(cardNumber)) {
            showCustomAlert('Please enter a valid 16-digit card number.', 'warning', 'Invalid Card');
            return;
        }
        
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
            showCustomAlert('Please enter expiry in MM/YY format.', 'warning', 'Invalid Expiry');
            return;
        }
        
        if (!/^\d{3}$/.test(cvv)) {
            showCustomAlert('Please enter a valid 3-digit CVV.', 'warning', 'Invalid CVV');
            return;
        }
    }
    
    try {
        // Ensure total amount calculation
        const cartTotal = cart.reduce((sum, item) => sum + (parseFloat(item.price) || 0), 0);
        const finalTotal = checkoutTotals.total || (cartTotal + DELIVERY_CHARGE) || 0;
        
        const orderData = {
            user_id: currentUser.id,
            items: cart.map(item => ({
                name: item.name,
                price: item.price,
                quantity: item.quantity || 1,
                img: item.img
            })),
            total_amount: finalTotal,
            payment_method: paymentMethod,
            customer: {
                first_name: firstName,
                last_name: lastName,
                email,
                address,
                payment_method: paymentMethod,
                card_last4: paymentMethod === 'card' ? cardNumber.slice(-4) : null
            }
        };
        
        const result = await apiCall('/orders/create', 'POST', orderData);
        
        // Close modal and show success message
        closeOrderDetailsModal();
        showCustomAlert('Order placed successfully! Order ID: ' + result.order_id, 'success', 'Order Placed');
        
        // Clear cart
        cart = [];
        cartCount = 0;
        updateCartCount();
        updateCartDisplay();
        closeCart();
        
        // Refresh orders if on My Orders page
        if (document.querySelector('.page.active')?.id === 'my-orders') {
            setTimeout(() => {
                loadMyOrders();
            }, 500);
        }
    } catch (error) {
        showCustomAlert('Checkout failed: ' + error.message, 'error', 'Checkout Failed');
    }
}

// ==================== HOSPITAL APPOINTMENTS FUNCTIONS ====================

async function loadHospitals() {
    try {
        const response = await apiCall('/hospitals');
        const hospitals = response.hospitals;
        
        // Populate hospital select dropdown
        const hospitalSelect = document.getElementById('hospital-select');
        if (hospitalSelect) {
            hospitalSelect.innerHTML = '<option value="">-- Choose a Hospital --</option>';
            hospitals.forEach(hospital => {
                const option = document.createElement('option');
                option.value = hospital.id;
                option.textContent = hospital.name;
                hospitalSelect.appendChild(option);
            });
        }
        
        // Display hospitals list
        const hospitalsList = document.getElementById('hospitals-list');
        if (hospitalsList) {
            hospitalsList.innerHTML = '';
            hospitals.forEach(hospital => {
                const hospitalCard = document.createElement('div');
                hospitalCard.className = 'col-12 col-sm-6 col-md-3 col-lg-3';
                hospitalCard.style.cursor = 'pointer';
                hospitalCard.innerHTML = `
                    <div class="hospital-card" style="transition: all 0.3s ease;">
                        <h4>${hospital.name}</h4>
                        <p><i class="fas fa-map-marker-alt"></i> ${hospital.address}</p>
                        <p><i class="fas fa-phone"></i> <a href="tel:${hospital.phone}" onclick="event.stopPropagation();">${hospital.phone}</a></p>
                    </div>
                `;
                hospitalCard.addEventListener('click', () => {
                    // Show hospital location on map
                    displayHospitalLocation(hospital);
                });
                hospitalCard.addEventListener('mouseenter', () => {
                    hospitalCard.querySelector('.hospital-card').style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.3)';
                    hospitalCard.querySelector('.hospital-card').style.transform = 'translateY(-4px)';
                });
                hospitalCard.addEventListener('mouseleave', () => {
                    hospitalCard.querySelector('.hospital-card').style.boxShadow = '';
                    hospitalCard.querySelector('.hospital-card').style.transform = '';
                });
                hospitalsList.appendChild(hospitalCard);
            });
        }
    } catch (error) {
        console.error('Error loading hospitals:', error);
    }
}

// Load Problem Types Function
function loadProblemTypes() {
    const problemSelect = document.getElementById('problem-select');
    if (problemSelect) {
        problemSelect.innerHTML = '<option value="">-- Select Problem Type --</option>';
        Object.entries(PROBLEM_TYPES).forEach(([key, problem]) => {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = problem.name;
            problemSelect.appendChild(option);
        });
        
        // Add event listener to show description when problem is selected
        problemSelect.addEventListener('change', function() {
            const selectedProblem = this.value;
            const descriptionEl = document.getElementById('problem-description');
            const timeSlotsInfo = document.getElementById('time-slots-info');
            
            if (selectedProblem && PROBLEM_TYPES[selectedProblem]) {
                const problem = PROBLEM_TYPES[selectedProblem];
                descriptionEl.textContent = problem.description;
                if (timeSlotsInfo) {
                    timeSlotsInfo.textContent = `Available slots for ${problem.name}: ${problem.timeSlots.join(', ')}`;
                }
            } else {
                descriptionEl.textContent = '';
                if (timeSlotsInfo) {
                    timeSlotsInfo.textContent = '';
                }
            }
            
            // Clear time slots when problem type changes
            document.getElementById('time-slots-container').innerHTML = '<p style="text-align: center; color: #999; margin-top: 10px;">Please select all fields above</p>';
            document.getElementById('selected-time').value = '';
        });
    }
}

async function getAvailableSlots() {
    const hospitalId = document.getElementById('hospital-select').value;
    const problemType = document.getElementById('problem-select').value;
    const appointmentDate = document.getElementById('appointment-date').value;
    
    if (!hospitalId || !problemType || !appointmentDate) {
        document.getElementById('time-slots-container').innerHTML = '<p style="text-align: center; color: #999; margin-top: 10px;">Please select hospital, problem type, and date</p>';
        return;
    }
    
    // Get time slots for the selected problem type
    const problemData = PROBLEM_TYPES[problemType];
    if (!problemData) {
        document.getElementById('time-slots-container').innerHTML = '<p style="text-align: center; color: #e74c3c; margin-top: 10px;">Invalid problem type selected</p>';
        return;
    }
    
    try {
        const response = await apiCall(`/hospital-appointments/available-slots?hospital_id=${hospitalId}&date=${appointmentDate}&problem_type=${problemType}`);
        
        // Check if response and slots exist
        if (!response || !response.slots) {
            console.error('Invalid response format:', response);
            document.getElementById('time-slots-container').innerHTML = '<p style="text-align: center; color: #e74c3c; margin-top: 10px;">Error loading time slots</p>';
            return;
        }
        
        const slots = response.slots;
        const slotsContainer = document.getElementById('time-slots-container');
        slotsContainer.innerHTML = '';
        
        if (slots.length === 0) {
            slotsContainer.innerHTML = '<p style="text-align: center; color: #999; margin-top: 10px;">No slots available for this date and problem type</p>';
            return;
        }
        
        // Create grid layout for time slots
        const slotsGrid = document.createElement('div');
        slotsGrid.className = 'row';
        
        slots.forEach(slot => {
            const colDiv = document.createElement('div');
            colDiv.className = 'col-12 col-sm-6 col-md-4 col-lg-3';
            
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `time-slot-btn ${slot.booked ? 'booked' : 'available'}`;
            button.textContent = slot.time;
            button.disabled = !!slot.booked;
            button.style.width = '100%';

            // Make booked slots fully non-interactive for keyboard and assistive tech
            if (slot.booked) {
                button.setAttribute('aria-disabled', 'true');
                button.tabIndex = -1;
            } else {
                button.onclick = function(e) {
                    e.preventDefault();
                    // Check if user is logged in before allowing selection
                    const userId = localStorage.getItem('user_id');
                    if (!userId) {
                        showCustomAlert('You must log in first to book an appointment', 'error', 'Login Required');
                        openAuthModal();
                        return;
                    }

                    document.querySelectorAll('.time-slot-btn').forEach(btn => btn.classList.remove('selected'));
                    this.classList.add('selected');
                    document.getElementById('selected-time').value = slot.time;
                };
            }

            colDiv.appendChild(button);
            slotsGrid.appendChild(colDiv);
        });
        
        slotsContainer.appendChild(slotsGrid);
        
    } catch (error) {
        console.error('Error fetching slots:', error);
        document.getElementById('time-slots-container').innerHTML = '<p style="text-align: center; color: #e74c3c; margin-top: 10px;">Error loading time slots: ' + error.message + '</p>';
    }
}

async function bookHospitalAppointment(event) {
    event.preventDefault();
    
    // Check if user is logged in
    const userId = localStorage.getItem('user_id');
    const userName = localStorage.getItem('user_name');
    const userEmail = localStorage.getItem('user_email');
    
    if (!userId) {
        // User is not logged in
        await showCustomAlert(
            'You need to create an account or log in to book an appointment. Click "Login" to proceed.',
            'error',
            'Account Required'
        );
        openAuthModal();
        return;
    }
    
    const hospitalId = document.getElementById('hospital-select').value;
    const problemType = document.getElementById('problem-select').value;
    const appointmentDate = document.getElementById('appointment-date').value;
    const appointmentTime = document.querySelector('.time-slot-btn.selected')?.textContent;
    
    if (!hospitalId) {
        await showCustomAlert('Please select a hospital', 'error', 'Missing Information');
        return;
    }
    
    if (!problemType) {
        await showCustomAlert('Please select a problem type', 'error', 'Missing Information');
        return;
    }
    
    if (!appointmentDate) {
        await showCustomAlert('Please select an appointment date', 'error', 'Missing Information');
        return;
    }
    
    if (!appointmentTime) {
        await showCustomAlert('Please select a time slot', 'error', 'Missing Information');
        return;
    }
    
    // Store appointment details for payment
    window.appointmentData = {
        user_id: parseInt(userId),
        hospital_id: hospitalId,
        problem_type: problemType,
        appointment_date: appointmentDate,
        appointment_time: appointmentTime
    };
    
    // Open payment modal instead of directly booking
    openAppointmentPaymentModal();
}

async function loadMyHospitalAppointments() {
    const userId = localStorage.getItem('user_id');
    if (!userId) {
        return;
    }
    
    try {
        const response = await apiCall(`/hospital-appointments/${userId}`);
        const appointments = response.appointments;
        
        const container = document.getElementById('my-hospital-appointments-container');
        container.innerHTML = '';
        
        if (appointments.length === 0) {
            container.innerHTML = '<p class="no-appointments">No appointments found. <a href="#" onclick="showPage(\'hospital-appointments\')">Book one now</a></p>';
            return;
        }
        
        appointments.forEach(appointment => {
            const card = document.createElement('div');
            card.className = 'appointment-card';
            card.innerHTML = `
                <div class="appointment-header">
                    <h4>${appointment.hospital_name}</h4>
                    <span class="status-badge ${appointment.status}">${appointment.status.toUpperCase()}</span>
                </div>
                <div class="appointment-details">
                    <p><i class="fas fa-calendar"></i> ${appointment.appointment_date}</p>
                    <p><i class="fas fa-clock"></i> ${appointment.appointment_time}</p>
                    <p><i class="fas fa-map-marker-alt"></i> ${appointment.hospital_address}</p>
                    <p><i class="fas fa-phone"></i> ${appointment.hospital_phone}</p>
                </div>
                ${appointment.status === 'scheduled' ? `
                    <button class="btn btn-danger" onclick="cancelHospitalAppointment(${appointment.id})">Cancel Appointment</button>
                ` : ''}
            `;
            container.appendChild(card);
        });
    } catch (error) {
        console.error('Error loading appointments:', error);
    }
}

async function cancelHospitalAppointment(appointmentId) {
    const userId = localStorage.getItem('user_id');
    if (!userId) {
        return;
    }
    
    const confirmed = confirm('Are you sure you want to cancel this appointment?');
    if (!confirmed) {
        return;
    }
    
    try {
        await apiCall(`/hospital-appointments/${appointmentId}/cancel`, 'POST', {
            user_id: parseInt(userId)
        });
        
        await showCustomAlert('Appointment cancelled successfully', 'success');
        loadMyHospitalAppointments();
    } catch (error) {
        await showCustomAlert(`Error: ${error.message}`, 'error');
    }
}

// Add hospital appointment form event listener
document.addEventListener('DOMContentLoaded', function() {
    // Check if user is already logged in
    checkUserLoginStatus();
    // Set min date for appointment date picker to today to prevent past dates
    const appointmentDateEl = document.getElementById('appointment-date');
    if (appointmentDateEl) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        appointmentDateEl.min = `${yyyy}-${mm}-${dd}`;
        // if no value set, default to today
        if (!appointmentDateEl.value) appointmentDateEl.value = `${yyyy}-${mm}-${dd}`;
    }
    
    const hospitalForm = document.getElementById('hospital-appointment-form');
    if (hospitalForm) {
        hospitalForm.addEventListener('submit', bookHospitalAppointment);
    }
    
    const hospitalSelect = document.getElementById('hospital-select');
    const appointmentDate = document.getElementById('appointment-date');
    const problemTypeSelect = document.getElementById('problem-select');
    
    if (hospitalSelect) {
        hospitalSelect.addEventListener('change', getAvailableSlots);
    }
    if (appointmentDate) {
        appointmentDate.addEventListener('change', getAvailableSlots);
    }
    if (problemTypeSelect) {
        problemTypeSelect.addEventListener('change', function() {
            // Update description and time slots based on hospital, date and problem type
            getAvailableSlots();
        });
    }
    
    // Load hospitals and problem types when page loads
    loadHospitals();
    loadProblemTypes();
});

// Initialize date inputs to start from tomorrow
function initializeDateInputs() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Format date as YYYY-MM-DD for input min attribute
    const minDate = tomorrow.toISOString().split('T')[0];
    
    // Set minimum date for all date inputs
    const dateInputs = [
        'lab-test-date',
        'appointment-date'
    ];
    
    dateInputs.forEach(inputId => {
        const input = document.getElementById(inputId);
        if (input) {
            input.setAttribute('min', minDate);
            // Also set max date to 1 month from tomorrow for practical booking
            const maxDate = new Date(tomorrow);
            maxDate.setMonth(maxDate.getMonth() + 1);
            input.setAttribute('max', maxDate.toISOString().split('T')[0]);
        }
    });
}

window.onload = function() {
    loadContent();
    
    // Cart button click handlers
    document.getElementById('cart-btn').addEventListener('click', openCart);
    
    const mobileCartBtn = document.querySelector('.mobile-cart-btn');
    if (mobileCartBtn) {
        mobileCartBtn.addEventListener('click', openCart);
    }
    
    // Set minimum date to tomorrow for all date inputs
    initializeDateInputs();
};

// ============ APPOINTMENT PAYMENT FUNCTIONS ============

function openAppointmentPaymentModal() {
    const modal = document.getElementById('appointment-payment-modal');
    const HOSPITALS = window.HOSPITALS_DATA || {
        'civil-hospital': { name: 'Civil Hospital Ahmedabad' },
        'sgh': { name: 'Smt. Sarojini Devi Charitable Hospital' },
        'ggh': { name: 'GCS Medical College Hospital' },
        'sbh': { name: 'Safdarjung Hospital Branch' }
    };
    
    // Populate appointment summary
    const appointmentData = window.appointmentData;
    document.getElementById('payment-hospital-name').textContent = HOSPITALS[appointmentData.hospital_id]?.name || appointmentData.hospital_id;
    document.getElementById('payment-appointment-date').textContent = appointmentData.appointment_date;
    document.getElementById('payment-appointment-time').textContent = appointmentData.appointment_time;
    
    // Pre-fill user details if logged in
    const userName = localStorage.getItem('user_name') || '';
    const userEmail = localStorage.getItem('user_email') || '';
    const userPhone = localStorage.getItem('user_phone') || '';
    
    const nameParts = userName.split(' ');
    document.getElementById('appointment-first-name').value = nameParts[0] || '';
    document.getElementById('appointment-last-name').value = nameParts.slice(1).join(' ') || '';
    document.getElementById('appointment-email').value = userEmail;
    document.getElementById('appointment-phone').value = userPhone;
    
    // Reset payment method to card
    document.getElementById('appointment-payment-card').checked = true;
    handleAppointmentPaymentMethodChange({ target: { value: 'card' } });
    
    // Reset form fields
    document.getElementById('appointment-payment-form').reset();
    document.getElementById('appointment-terms-agree').checked = false;
    
    // Reset card details fields but keep them required
    ['appointment-card-number', 'appointment-card-expiry', 'appointment-card-cvv'].forEach(id => {
        const field = document.getElementById(id);
        field.value = '';
        field.required = true;
    });
    
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeAppointmentPaymentModal() {
    const modal = document.getElementById('appointment-payment-modal');
    modal.classList.remove('open');
    document.body.style.overflow = 'auto';
}

function handleAppointmentPaymentMethodChange(event) {
    const method = event.target.value;
    const cardSection = document.getElementById('appointment-card-details-section');
    const bankSection = document.getElementById('appointment-bank-details-section');
    
    if (method === 'card') {
        cardSection.style.display = 'grid';
        bankSection.style.display = 'none';
        ['appointment-card-number', 'appointment-card-expiry', 'appointment-card-cvv'].forEach(id => {
            document.getElementById(id).required = true;
        });
        document.getElementById('appointment-upi-id').required = false;
    } else if (method === 'bank') {
        cardSection.style.display = 'none';
        bankSection.style.display = 'block';
        ['appointment-card-number', 'appointment-card-expiry', 'appointment-card-cvv'].forEach(id => {
            document.getElementById(id).required = false;
        });
        document.getElementById('appointment-upi-id').required = false;
    }
}

async function submitAppointmentPayment(event) {
    event.preventDefault();
    
    if (!window.appointmentData) {
        await showCustomAlert('Appointment data not found. Please try again.', 'error', 'Error');
        return;
    }
    
    const firstName = document.getElementById('appointment-first-name').value.trim();
    const lastName = document.getElementById('appointment-last-name').value.trim();
    const email = document.getElementById('appointment-email').value.trim();
    const phone = document.getElementById('appointment-phone').value.trim();
    const termsAgreed = document.getElementById('appointment-terms-agree').checked;
    const paymentMethodValue = document.querySelector('input[name="appointment-payment-method"]:checked')?.value;
    
    // Map form values to API values
    const paymentMethodMap = {
        'card': 'credit_card',
        'bank': 'debit_card'
    };
    const paymentMethod = paymentMethodMap[paymentMethodValue] || paymentMethodValue;
    
    if (!firstName || !lastName || !email || !phone || !paymentMethod) {
        await showCustomAlert('Please fill all required fields.', 'warning', 'Missing Information');
        return;
    }
    
    // Validate phone number
    if (!/^[0-9]{10}$/.test(phone)) {
        await showCustomAlert('Please enter a valid 10-digit phone number.', 'warning', 'Invalid Phone');
        return;
    }
    
    if (!termsAgreed) {
        await showCustomAlert('Please agree to the terms to proceed.', 'warning', 'Confirmation Required');
        return;
    }
    
    let cardNumber = '';
    let expiry = '';
    let cvv = '';
    
    // Validate card details if card payment method is selected
    if (paymentMethod === 'credit_card') {
        cardNumber = document.getElementById('appointment-card-number').value.replace(/\s+/g, '').trim();
        expiry = document.getElementById('appointment-card-expiry').value.trim();
        cvv = document.getElementById('appointment-card-cvv').value.trim();
        
        if (!/^\d{16}$/.test(cardNumber)) {
            await showCustomAlert('Please enter a valid 16-digit card number.', 'warning', 'Invalid Card');
            return;
        }
        
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
            await showCustomAlert('Please enter expiry in MM/YY format.', 'warning', 'Invalid Expiry');
            return;
        }
        
        if (!/^\d{3}$/.test(cvv)) {
            await showCustomAlert('Please enter a valid 3-digit CVV.', 'warning', 'Invalid CVV');
            return;
        }
    }
    
    try {
        // Prepare appointment booking with payment
        const appointmentPaymentData = {
            user_id: window.appointmentData.user_id,
            hospital_id: window.appointmentData.hospital_id,
            appointment_date: window.appointmentData.appointment_date,
            appointment_time: window.appointmentData.appointment_time,
            payment_method: paymentMethod,
            patient_name: `${firstName} ${lastName}`,
            patient_email: email,
            patient_phone: phone,
            confirmation_fee: 100,
            payment_details: {
                card_last4: paymentMethod === 'credit_card' ? cardNumber.slice(-4) : null,
                payment_method: paymentMethod
            }
        };
        
        // Call the appointment booking endpoint with payment
        const response = await apiCall('/hospital-appointments/book-with-payment', 'POST', appointmentPaymentData);
        
        closeAppointmentPaymentModal();
        
        // Show success message
        let emailNotice = '';
        if (response.email_sent === false) {
            emailNotice = `\n\n(Email delivery failed: ${response.email_error || 'unknown error'})`;
        }
        await showCustomAlert(
            `✅ Appointment Confirmed!\n\nHospital: ${response.hospital.name}\nDate: ${response.appointment_date}\nTime: ${response.appointment_time}\nFee Paid: ₹${response.confirmation_fee}\n\nA confirmation email was ${response.email_sent ? 'sent' : 'not sent'} to ${email}.${emailNotice}`,
            'success',
            'Booking & Payment Successful'
        );
        
        // Reset form
        document.getElementById('hospital-appointment-form').reset();
        document.getElementById('time-slots-container').innerHTML = '';
        document.getElementById('payment-confirm').checked = false;
        
        // Clear appointment data
        window.appointmentData = null;
        
        // Reload appointments
        loadMyHospitalAppointments();
    } catch (error) {
        await showCustomAlert(
            `Payment or booking failed: ${error.message || 'Please try again'}`,
            'error',
            'Transaction Failed'
        );
    }
}

// ==================== AI HEALTH ASSISTANT FUNCTIONS ====================

// Switch between AI tabs
function switchAiTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.ai-tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Remove active class from all buttons
    document.querySelectorAll('.ai-tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show selected tab
    const selectedTab = document.getElementById(tabName);
    if (selectedTab) {
        selectedTab.classList.add('active');
    }
    
    // Mark button as active
    event.target.classList.add('active');
}

// Show loading indicator
function showAiLoading() {
    document.getElementById('ai-loading').style.display = 'flex';
}

// Hide loading indicator
function hideAiLoading() {
    document.getElementById('ai-loading').style.display = 'none';
}

// ========== VOICE AND LANGUAGE FUNCTIONALITY ==========

// Voice Recognition Setup
let recognition = null;
let currentVoiceInput = null;
let voices = [];

// Initialize speech recognition and text-to-speech
function initializeVoiceFeatures() {
    // Initialize Speech Recognition
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        
        recognition.onstart = function() {
            console.log('Voice recognition started');
            if (currentVoiceInput) {
                const btn = document.querySelector(`[onclick*="'${currentVoiceInput}'"]`);
                if (btn) {
                    btn.classList.add('recording');
                    const icon = btn.querySelector('i');
                    if (icon) icon.className = 'fas fa-stop';
                }
            }
        };
        
        recognition.onresult = function(event) {
            const transcript = event.results[0][0].transcript;
            if (currentVoiceInput) {
                const element = document.getElementById(currentVoiceInput);
                if (element) {
                    element.value = transcript;
                    element.focus();
                }
            }
        };
        
        recognition.onerror = function(event) {
            console.error('Speech recognition error:', event.error);
            showCustomAlert('Voice recognition error: ' + event.error, 'error', 'Voice Input Failed');
            resetVoiceInput();
        };
        
        recognition.onend = function() {
            console.log('Voice recognition ended');
            resetVoiceInput();
        };
    } else {
        console.warn('Speech recognition not supported');
    }
    
    // Initialize Text-to-Speech voices
    if ('speechSynthesis' in window) {
        speechSynthesis.onvoiceschanged = function() {
            voices = speechSynthesis.getVoices();
        };
        // Initial load
        voices = speechSynthesis.getVoices();
    }
    
    // Initialize speech rate slider
    const speechRateSlider = document.getElementById('speech-rate');
    const rateValue = document.getElementById('rate-value');
    
    if (speechRateSlider && rateValue) {
        speechRateSlider.addEventListener('input', function() {
            rateValue.textContent = parseFloat(this.value).toFixed(1) + 'x';
        });
    }
}

// Start voice input for a specific element
function startVoiceInput(elementId) {
    if (!recognition) {
        showCustomAlert('Voice input not supported in this browser', 'warning', 'Not Supported');
        return;
    }
    
    // Get selected language
    const languageSelect = document.getElementById('ai-language');
    const selectedLanguage = languageSelect ? languageSelect.value : 'en';
    
    // Set recognition language
    const languageMap = {
        'en': 'en-US',
        'hi': 'hi-IN',
        'gu': 'gu-IN',
        'mr': 'mr-IN',
        'ta': 'ta-IN',
        'te': 'te-IN',
        'kn': 'kn-IN',
        'bn': 'bn-IN',
        'pa': 'pa-IN',
        'ml': 'ml-IN'
    };
    
    recognition.lang = languageMap[selectedLanguage] || 'en-US';
    currentVoiceInput = elementId;
    
    try {
        recognition.start();
    } catch (error) {
        console.error('Failed to start voice recognition:', error);
        showCustomAlert('Failed to start voice input', 'error', 'Voice Input Failed');
        resetVoiceInput();
    }
}

// Reset voice input state
function resetVoiceInput() {
    if (currentVoiceInput) {
        const btn = document.querySelector(`[onclick*="'${currentVoiceInput}'"]`);
        if (btn) {
            btn.classList.remove('recording');
            const icon = btn.querySelector('i');
            if (icon) icon.className = 'fas fa-microphone';
        }
        currentVoiceInput = null;
    }
}

// Text-to-Speech functionality
function speakText(containerId) {
    if (!('speechSynthesis' in window)) {
        showCustomAlert('Text-to-speech not supported in this browser', 'warning', 'Not Supported');
        return;
    }
    
    const container = document.getElementById(containerId);
    if (!container) return;
    
    const resultContent = container.querySelector('.result-content');
    if (!resultContent) return;
    
    let textToSpeak = resultContent.textContent || resultContent.innerText;
    
    if (!textToSpeak.trim()) {
        showCustomAlert('No text to speak', 'warning', 'Nothing to Read');
        return;
    }
    
    // Cancel any ongoing speech
    speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    
    // Get speech settings
    const speechRate = document.getElementById('speech-rate');
    if (speechRate) {
        utterance.rate = parseFloat(speechRate.value);
    }
    
    // Get selected language and find appropriate voice
    const languageSelect = document.getElementById('ai-language');
    const selectedLanguage = languageSelect ? languageSelect.value : 'en';
    
    const languageMap = {
        'en': 'en',
        'hi': 'hi',
        'gu': 'gu',
        'mr': 'mr', 
        'ta': 'ta',
        'te': 'te',
        'kn': 'kn',
        'bn': 'bn',
        'pa': 'pa',
        'ml': 'ml'
    };
    
    const targetLang = languageMap[selectedLanguage] || 'en';
    const voice = voices.find(v => v.lang.startsWith(targetLang)) || voices.find(v => v.lang.startsWith('en'));
    
    if (voice) {
        utterance.voice = voice;
    }
    
    // Visual feedback
    const speakBtn = container.querySelector('.btn-voice');
    if (speakBtn) {
        speakBtn.classList.add('speaking');
        const icon = speakBtn.querySelector('i');
        if (icon) icon.className = 'fas fa-stop';
        
        utterance.onend = function() {
            speakBtn.classList.remove('speaking');
            if (icon) icon.className = 'fas fa-volume-up';
        };
        
        utterance.onerror = function(event) {
            speakBtn.classList.remove('speaking');
            if (icon) icon.className = 'fas fa-volume-up';
            console.error('Speech synthesis error:', event.error);
        };
        
        // Allow stopping speech by clicking again
        speakBtn.onclick = function() {
            if (speakBtn.classList.contains('speaking')) {
                speechSynthesis.cancel();
                speakBtn.classList.remove('speaking');
                if (icon) icon.className = 'fas fa-volume-up';
            } else {
                speakText(containerId);
            }
        };
    }
    
    speechSynthesis.speak(utterance);
}

// Toggle voice settings panel
function toggleVoiceSettings() {
    const panel = document.getElementById('voice-settings-panel');
    if (panel) {
        if (panel.style.display === 'none' || !panel.style.display) {
            panel.style.display = 'block';
        } else {
            panel.style.display = 'none';
        }
    }
}

// Initialize voice features when page loads
document.addEventListener('DOMContentLoaded', function() {
    initializeVoiceFeatures();
    
    // Close voice settings when clicking outside
    document.addEventListener('click', function(event) {
        const panel = document.getElementById('voice-settings-panel');
        const button = document.getElementById('voice-settings-btn');
        
        if (panel && button && 
            !panel.contains(event.target) && 
            !button.contains(event.target)) {
            panel.style.display = 'none';
        }
    });
});

// ========== SYMPTOM ANALYZER ==========

async function analyzeSymptomsSubmit(event) {
    event.preventDefault();
    
    const symptoms = document.getElementById('symptoms-input').value.trim();
    const age = document.getElementById('symptom-age').value;
    const gender = document.getElementById('symptom-gender').value;
    const medicalHistory = document.getElementById('medical-history').value.trim();
    const language = document.getElementById('ai-language').value || 'en';
    
    if (!symptoms) {
        showCustomAlert('Please describe your symptoms', 'warning', 'Required');
        return;
    }
    
    showAiLoading();
    
    try {
        const result = await apiCall('/ai/symptom-analyzer', 'POST', {
            symptoms,
            age: age || null,
            gender: gender || null,
            medical_history: medicalHistory,
            language: language
        });
        
        hideAiLoading();
        
        const resultDiv = document.getElementById('symptom-result');
        const resultContent = resultDiv.querySelector('.result-content');
        
        // Format the response with markdown-like styling
        const formattedResponse = result.analysis
            .split('\n')
            .map(line => {
                // Bold headings
                if (line.includes('**') && line.includes('**')) {
                    return '<strong>' + line.replace(/\*\*/g, '') + '</strong>';
                }
                // Bullets
                if (line.trim().startsWith('-')) {
                    return '<li>' + line.trim().substring(1) + '</li>';
                }
                // Regular paragraphs
                if (line.trim()) {
                    return '<p>' + line + '</p>';
                }
                return '';
            })
            .join('');
        
        resultContent.innerHTML = formattedResponse || result.analysis;
        resultDiv.style.display = 'block';
        
        // Auto-speak if enabled
        const autoSpeak = document.getElementById('auto-speak');
        if (autoSpeak && autoSpeak.checked) {
            setTimeout(() => speakText('symptom-result'), 500);
        }
        
        // Scroll to result
        setTimeout(() => {
            resultDiv.scrollIntoView({ behavior: 'smooth' });
        }, 100);
        
    } catch (error) {
        hideAiLoading();
        showCustomAlert('Failed to analyze symptoms: ' + error.message, 'error', 'Error');
    }
}

function clearSymptomResult() {
    document.getElementById('symptom-result').style.display = 'none';
    document.getElementById('symptom-form').reset();
}

// ========== HEALTH Q&A ==========

async function askHealthQuestionSubmit(event) {
    event.preventDefault();
    
    const question = document.getElementById('health-question').value.trim();
    const language = document.getElementById('ai-language').value || 'en';
    
    if (!question) {
        showCustomAlert('Please ask a health question', 'warning', 'Required');
        return;
    }
    
    showAiLoading();
    
    try {
        const result = await apiCall('/ai/health-qa', 'POST', {
            question,
            language: language
        });
        
        hideAiLoading();
        
        const resultDiv = document.getElementById('qa-result');
        const resultContent = resultDiv.querySelector('.result-content');
        
        // Format the response
        const formattedResponse = result.answer
            .split('\n')
            .map(line => {
                // Bold headings
                if (line.includes('**') && line.includes('**')) {
                    return '<strong>' + line.replace(/\*\*/g, '') + '</strong>';
                }
                // Bullets
                if (line.trim().startsWith('-')) {
                    return '<li>' + line.trim().substring(1) + '</li>';
                }
                // Regular paragraphs
                if (line.trim()) {
                    return '<p>' + line + '</p>';
                }
                return '';
            })
            .join('');
        
        resultContent.innerHTML = formattedResponse || result.answer;
        resultDiv.style.display = 'block';
        
        // Auto-speak if enabled
        const autoSpeak = document.getElementById('auto-speak');
        if (autoSpeak && autoSpeak.checked) {
            setTimeout(() => speakText('qa-result'), 500);
        }
        
        // Scroll to result
        setTimeout(() => {
            resultDiv.scrollIntoView({ behavior: 'smooth' });
        }, 100);
        
    } catch (error) {
        hideAiLoading();
        showCustomAlert('Failed to get answer: ' + error.message, 'error', 'Error');
    }
}

function clearQAResult() {
    document.getElementById('qa-result').style.display = 'none';
    document.getElementById('qa-form').reset();
}

// ========== MEDICINE INFORMATION ==========

async function getMedicineInfoSubmit(event) {
    event.preventDefault();
    
    const medicineName = document.getElementById('medicine-name').value.trim();
    const language = document.getElementById('ai-language').value || 'en';
    
    if (!medicineName) {
        showCustomAlert('Please enter a medicine name', 'warning', 'Required');
        return;
    }
    
    showAiLoading();
    
    try {
        const result = await apiCall('/ai/medicine-info', 'POST', {
            medicine_name: medicineName,
            language: language
        });
        
        hideAiLoading();
        
        const resultDiv = document.getElementById('medicine-result');
        const resultContent = resultDiv.querySelector('.result-content');
        
        // Format the response
        const formattedResponse = result.medicine_info
            .split('\n')
            .map(line => {
                // Bold headings
                if (line.includes('**') && line.includes('**')) {
                    return '<strong>' + line.replace(/\*\*/g, '') + '</strong>';
                }
                // Bullets
                if (line.trim().startsWith('-') || line.trim().startsWith('•')) {
                    return '<li>' + line.trim().substring(1) + '</li>';
                }
                // Regular paragraphs
                if (line.trim()) {
                    return '<p>' + line + '</p>';
                }
                return '';
            })
            .join('');
        
        resultContent.innerHTML = formattedResponse || result.medicine_info;
        resultDiv.style.display = 'block';
        
        // Auto-speak if enabled
        const autoSpeak = document.getElementById('auto-speak');
        if (autoSpeak && autoSpeak.checked) {
            setTimeout(() => speakText('medicine-result'), 500);
        }
        
        // Scroll to result
        setTimeout(() => {
            resultDiv.scrollIntoView({ behavior: 'smooth' });
        }, 100);
        
    } catch (error) {
        hideAiLoading();
        showCustomAlert('Failed to get medicine info: ' + error.message, 'error', 'Error');
    }
}

function clearMedicineResult() {
    document.getElementById('medicine-result').style.display = 'none';
    document.getElementById('medicine-form').reset();
}

// Initialize date inputs to start from tomorrow
function initializeDateInputs() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Format date as YYYY-MM-DD for input min attribute
    const minDate = tomorrow.toISOString().split('T')[0];
    
    // Set minimum date for all date inputs
    const dateInputs = [
        'lab-test-date',
        'appointment-date'
    ];
    
    dateInputs.forEach(inputId => {
        const input = document.getElementById(inputId);
        if (input) {
            input.setAttribute('min', minDate);
            // Also set max date to 1 month from tomorrow for practical booking
            const maxDate = new Date(tomorrow);
            maxDate.setMonth(maxDate.getMonth() + 1);
            input.setAttribute('max', maxDate.toISOString().split('T')[0]);
        }
    });
}

// ==================== LAB TEST BOOKING FUNCTIONS ====================

async function loadLabTests() {
    try {
        // Set minimum date to tomorrow (prevent past dates and today)
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const year = tomorrow.getFullYear();
        const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const day = String(tomorrow.getDate()).padStart(2, '0');
        const minDateString = `${year}-${month}-${day}`;
        const dateInput = document.getElementById('lab-test-date');
        if (dateInput) {
            dateInput.min = minDateString;
        }
        
        const response = await apiCall('/lab-tests');
        const tests = response.lab_tests;
        
        // Populate test select dropdown
        const testSelect = document.getElementById('lab-test-select');
        testSelect.innerHTML = '<option value="">-- Choose a Test --</option>';
        tests.forEach(test => {
            const option = document.createElement('option');
            option.value = test.id;
            option.textContent = `${test.name} - ₹${test.price}`;
            option.dataset.price = test.price;
            testSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading lab tests:', error);
    }
}

async function loadLabs() {
    try {
        const response = await apiCall('/labs');
        const labs = response.labs;
        
        // Populate lab select dropdown
        const labSelect = document.getElementById('lab-select');
        labSelect.innerHTML = '<option value="">-- Choose a Lab --</option>';
        labs.forEach(lab => {
            const option = document.createElement('option');
            option.value = lab.id;
            option.textContent = lab.name;
            labSelect.appendChild(option);
        });
        
        // Display labs info
        const labsList = document.getElementById('labs-list');
        labsList.innerHTML = '';
        labs.forEach(lab => {
            const labCard = document.createElement('div');
            labCard.className = 'col-12 col-sm-6 col-md-3 col-lg-3';
            labCard.style.cursor = 'pointer';
            labCard.innerHTML = `
                <div class="hospital-card" style="transition: all 0.3s ease;">
                    <h4>${lab.name}</h4>
                    <p><i class="fas fa-map-marker-alt"></i> ${lab.address}</p>
                    <p><i class="fas fa-phone"></i> <a href="tel:${lab.phone}">${lab.phone}</a></p>
                    <p><i class="fas fa-envelope"></i> ${lab.email}</p>
                </div>
            `;
            labCard.addEventListener('click', () => {
                // Navigate to Lab Locations page
                showPage('store-locator');
                // Show this lab on the map
                setTimeout(() => {
                    loadLabsForLocator();
                    setTimeout(() => {
                        // Find and click the lab card in the locator
                        const labCards = document.querySelectorAll('.store-card');
                        labCards.forEach(card => {
                            if (card.textContent.includes(lab.name)) {
                                card.click();
                            }
                        });
                    }, 500);
                }, 200);
            });
            labCard.addEventListener('mouseenter', () => {
                labCard.querySelector('.hospital-card').style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.3)';
                labCard.querySelector('.hospital-card').style.transform = 'translateY(-4px)';
            });
            labCard.addEventListener('mouseleave', () => {
                labCard.querySelector('.hospital-card').style.boxShadow = '';
                labCard.querySelector('.hospital-card').style.transform = '';
            });
            labsList.appendChild(labCard);
        });
    } catch (error) {
        console.error('Error loading labs:', error);
    }
}

async function loadLabsForLocator() {
    try {
        // Initialize map
        initializeMap();
        
        const response = await apiCall('/labs');
        const labs = response.labs;
        
        const sidebar = document.getElementById('lab-locations-sidebar');
        sidebar.innerHTML = '';
        
        if (!labs || labs.length === 0) {
            sidebar.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">No lab locations available</p>';
            return;
        }
        
        labs.forEach((lab, index) => {
            const labCard = document.createElement('div');
            labCard.className = `store-card ${index === 0 ? 'active' : ''}`;
            labCard.onclick = () => displayLabDetails(lab, labCard);
            labCard.innerHTML = `
                <h3>${lab.name}</h3>
                <p>${lab.address}</p>
                <span style="font-size: 12px; color: #666;"><i class="fas fa-phone"></i> ${lab.phone}</span>
            `;
            sidebar.appendChild(labCard);
        });
        
        // Display first lab by default
        if (labs.length > 0) {
            displayLabDetails(labs[0], document.querySelector('.store-card'));
        }
    } catch (error) {
        console.error('Error loading labs for locator:', error);
        const sidebar = document.getElementById('lab-locations-sidebar');
        sidebar.innerHTML = '<p style="text-align: center; color: #e74c3c; padding: 20px;">Failed to load lab locations</p>';
    }
}

function displayLabDetails(lab, cardElement) {
    // Update which card is active
    document.querySelectorAll('.store-card').forEach(card => card.classList.remove('active'));
    if (cardElement) {
        cardElement.classList.add('active');
    }
    
    // Display lab details in the info panel
    const infoPanel = document.getElementById('lab-contact-info');
    infoPanel.innerHTML = `
        <h3 style="color: #667eea; margin: 0 0 15px 0;">${lab.name}</h3>
        <div style="margin: 12px 0;">
            <p style="margin: 8px 0;"><strong><i class="fas fa-map-marker-alt" style="color: #667eea; margin-right: 10px;"></i>Address:</strong></p>
            <p style="margin: 8px 0 0 0; color: #555;">${lab.address}</p>
        </div>
        <div style="margin: 12px 0;">
            <p style="margin: 8px 0;"><strong><i class="fas fa-phone" style="color: #667eea; margin-right: 10px;"></i>Phone:</strong></p>
            <p style="margin: 8px 0 0 0;">
                <a href="tel:${lab.phone}" style="color: #667eea; text-decoration: none;">${lab.phone}</a>
            </p>
        </div>
        <div style="margin: 12px 0;">
            <p style="margin: 8px 0;"><strong><i class="fas fa-envelope" style="color: #667eea; margin-right: 10px;"></i>Email:</strong></p>
            <p style="margin: 8px 0 0 0;"><a href="mailto:${lab.email}" style="color: #667eea; text-decoration: none;">${lab.email}</a></p>
        </div>
    `;
    
    // Update map with lab location using Leaflet
    if (map) {
        geocodeAddress(lab.address).then(location => {
            if (location) {
                // Remove previous marker
                if (currentLabMarker) {
                    map.removeLayer(currentLabMarker);
                }
                
                // Add new marker
                currentLabMarker = L.marker([location.lat, location.lng], {
                    title: lab.name
                }).addTo(map);
                
                // Add popup
                const popupContent = `
                    <div style="font-family: Arial; font-size: 14px; max-width: 250px;">
                        <strong style="color: #667eea; display: block; margin-bottom: 8px;">${lab.name}</strong>
                        <p style="margin: 5px 0; font-size: 13px;">${lab.address}</p>
                        <p style="margin: 5px 0;"><a href="tel:${lab.phone}" style="color: #667eea; text-decoration: none;"><i class="fas fa-phone"></i> ${lab.phone}</a></p>
                    </div>
                `;
                currentLabMarker.bindPopup(popupContent).openPopup();
                
                // Center map on the location
                map.setView([location.lat, location.lng], 15);
            } else {
                console.error('Could not geocode address:', lab.address);
            }
        });
    }
}

// Display Hospital Location on Map
function displayHospitalLocation(hospital) {
    // Create modal if it doesn't exist
    let modal = document.getElementById('hospital-location-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'hospital-location-modal';
        modal.style.cssText = 'display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 2000; justify-content: center; align-items: center; padding: 20px;';
        
        const content = document.createElement('div');
        content.style.cssText = 'background: white; border-radius: 12px; width: 90%; max-width: 700px; height: 90vh; max-height: 600px; display: flex; flex-direction: column; box-shadow: 0 10px 40px rgba(0,0,0,0.3);';
        
        const header = document.createElement('div');
        header.style.cssText = 'padding: 20px; border-bottom: 1px solid #e0e0e0; display: flex; justify-content: space-between; align-items: center;';
        header.innerHTML = `
            <h3 style="margin: 0; color: #2c3e50;" id="hospital-modal-title">Hospital Location</h3>
            <button onclick="document.getElementById('hospital-location-modal').style.display='none';" style="background: #e74c3c; color: white; border: none; width: 30px; height: 30px; border-radius: 50%; cursor: pointer; font-size: 18px;">×</button>
        `;
        
        const mapContainer = document.createElement('div');
        mapContainer.id = 'hospital-modal-map';
        mapContainer.style.cssText = 'flex: 1; min-height: 300px;';
        
        const infoDiv = document.createElement('div');
        infoDiv.id = 'hospital-modal-info';
        infoDiv.style.cssText = 'padding: 20px; border-top: 1px solid #e0e0e0; background: #f9f9f9; max-height: 150px; overflow-y: auto;';
        
        content.appendChild(header);
        content.appendChild(mapContainer);
        content.appendChild(infoDiv);
        modal.appendChild(content);
        document.body.appendChild(modal);
    }
    
    // Update modal title
    document.getElementById('hospital-modal-title').textContent = hospital.name;
    
    // Update hospital info
    document.getElementById('hospital-modal-info').innerHTML = `
        <h4 style="margin: 0 0 10px 0; color: #667eea;">${hospital.name}</h4>
        <p style="margin: 8px 0;"><strong><i class="fas fa-map-marker-alt" style="color: #667eea; margin-right: 8px;"></i>Address:</strong> ${hospital.address}</p>
        <p style="margin: 8px 0;"><strong><i class="fas fa-phone" style="color: #667eea; margin-right: 8px;"></i>Phone:</strong> <a href="tel:${hospital.phone}" style="color: #667eea; text-decoration: none;">${hospital.phone}</a></p>
    `;
    
    // Show modal
    modal.style.display = 'flex';
    
    // Initialize map in modal
    setTimeout(() => {
        const mapDiv = document.getElementById('hospital-modal-map');
        
        // Check if a map instance already exists
        let hospitalMap = null;
        if (hospitalMap) {
            hospitalMap.remove();
        }
        
        // Initialize new map
        hospitalMap = L.map('hospital-modal-map').setView([23.0225, 72.5714], 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(hospitalMap);
        
        // Geocode and show hospital location
        geocodeAddress(hospital.address).then(location => {
            if (location) {
                // Add marker
                const marker = L.marker([location.lat, location.lng], {
                    title: hospital.name
                }).addTo(hospitalMap);
                
                // Add popup
                const popupContent = `
                    <div style="font-family: Arial; font-size: 14px; max-width: 250px;">
                        <strong style="color: #667eea; display: block; margin-bottom: 8px;">${hospital.name}</strong>
                        <p style="margin: 5px 0; font-size: 13px;">${hospital.address}</p>
                        <p style="margin: 5px 0;"><a href="tel:${hospital.phone}" style="color: #667eea; text-decoration: none;"><i class="fas fa-phone"></i> ${hospital.phone}</a></p>
                    </div>
                `;
                marker.bindPopup(popupContent).openPopup();
                
                // Center map on location
                hospitalMap.setView([location.lat, location.lng], 15);
            }
        });
    }, 100);
}

async function getLabAvailableSlots() {
    const labId = document.getElementById('lab-select').value;
    const testId = document.getElementById('lab-test-select').value;
    const testDate = document.getElementById('lab-test-date').value;
    
    if (!labId || !testId || !testDate) {
        document.getElementById('lab-time-slots-container').innerHTML = '<p style="text-align: center; color: #999; margin-top: 10px;">Please select lab, test, and date</p>';
        return;
    }
    
    try {
        const response = await apiCall(`/lab-tests/available-slots?lab_id=${labId}&test_id=${testId}&date=${testDate}`);
        
        if (!response || !response.slots) {
            console.error('Invalid response format:', response);
            document.getElementById('lab-time-slots-container').innerHTML = '<p style="text-align: center; color: #e74c3c; margin-top: 10px;">Error loading time slots</p>';
            return;
        }
        
        const slots = response.slots;
        const slotsContainer = document.getElementById('lab-time-slots-container');
        slotsContainer.innerHTML = '';
        
        if (slots.length === 0) {
            slotsContainer.innerHTML = '<p style="text-align: center; color: #999; margin-top: 10px;">No slots available for this date</p>';
            return;
        }
        
        slots.forEach(slot => {
            const colDiv = document.createElement('div');
            colDiv.className = 'col-12 col-sm-6 col-md-4 col-lg-3';
            
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `time-slot-btn ${slot.booked ? 'booked' : 'available'}`;
            button.textContent = slot.time;
            button.disabled = !!slot.booked;
            button.style.width = '100%';

            if (slot.booked) {
                button.setAttribute('aria-disabled', 'true');
                try { button.tabIndex = -1; } catch (e) {}
            } else {
                button.onclick = function(e) {
                    e.preventDefault();
                    const userId = localStorage.getItem('user_id');
                    if (!userId) {
                        showCustomAlert('You must log in first to book a lab test', 'error', 'Login Required');
                        openAuthModal();
                        return;
                    }

                    document.querySelectorAll('#lab-time-slots-container .time-slot-btn').forEach(btn => btn.classList.remove('selected'));
                    this.classList.add('selected');
                    document.getElementById('lab-selected-time').value = slot.time;
                };
            }

            colDiv.appendChild(button);
            slotsContainer.appendChild(colDiv);
        });
    } catch (error) {
        console.error('Error fetching slots:', error);
        document.getElementById('lab-time-slots-container').innerHTML = '<p style="text-align: center; color: #e74c3c; margin-top: 10px;">Error loading time slots: ' + error.message + '</p>';
    }
}

async function bookLabTest(event) {
    event.preventDefault();
    
    const userId = localStorage.getItem('user_id');
    const userName = localStorage.getItem('user_name');
    const userEmail = localStorage.getItem('user_email');
    
    if (!userId) {
        await showCustomAlert(
            'You need to create an account or log in to book a lab test. Click "Login" to proceed.',
            'error',
            'Account Required'
        );
        openAuthModal();
        return false;
    }
    
    const labId = document.getElementById('lab-select').value;
    const testId = document.getElementById('lab-test-select').value;
    const labDate = document.getElementById('lab-test-date').value;
    const selectedTime = document.getElementById('lab-selected-time').value;
    const paymentConfirmed = document.getElementById('lab-payment-confirm').checked;
    
    if (!labId || !testId || !labDate || !selectedTime) {
        await showCustomAlert('Please select lab, test, date, and time slot', 'warning', 'Missing Information');
        return false;
    }
    
    if (!paymentConfirmed) {
        await showCustomAlert('Please confirm the payment to proceed with booking', 'warning', 'Payment Confirmation Required');
        return false;
    }
    
    // Store booking data and open payment modal
    window.labTestData = {
        user_id: userId,
        lab_id: labId,
        test_id: testId,
        appointment_date: labDate,
        appointment_time: selectedTime
    };
    
    openLabTestPaymentModal();
    return false;
}

function openLabTestPaymentModal() {
    if (!window.labTestData) {
        showCustomAlert('Lab test data not found. Please try again.', 'error', 'Error');
        return;
    }
    
    // Get test and lab info from dropdowns to display
    const testSelect = document.getElementById('lab-test-select');
    const labSelect = document.getElementById('lab-select');
    const selectedTestOption = testSelect.options[testSelect.selectedIndex];
    const selectedLabOption = labSelect.options[labSelect.selectedIndex];
    
    // Populate summary
    document.getElementById('payment-lab-name').textContent = selectedLabOption.text;
    document.getElementById('payment-test-name').textContent = selectedTestOption.text.split(' - ')[0];
    document.getElementById('payment-lab-date').textContent = window.labTestData.appointment_date;
    document.getElementById('payment-lab-time').textContent = window.labTestData.appointment_time;
    
    // Reset form
    document.getElementById('lab-test-payment-form').reset();
    document.getElementById('lab-payment-card').checked = true;
    handleLabPaymentMethodChange({ target: { value: 'card' } });
    
    // Show modal
    document.getElementById('lab-test-payment-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeLabTestPaymentModal() {
    document.getElementById('lab-test-payment-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

function handleLabPaymentMethodChange(event) {
    const method = event.target.value;
    const cardSection = document.getElementById('lab-card-details-section');
    const bankSection = document.getElementById('lab-bank-details-section');
    
    if (method === 'card') {
        cardSection.style.display = 'grid';
        bankSection.style.display = 'none';
        ['lab-card-number', 'lab-card-expiry', 'lab-card-cvv'].forEach(id => {
            document.getElementById(id).required = true;
        });
        document.getElementById('lab-upi-id').required = false;
    } else if (method === 'bank') {
        cardSection.style.display = 'none';
        bankSection.style.display = 'block';
        ['lab-card-number', 'lab-card-expiry', 'lab-card-cvv'].forEach(id => {
            document.getElementById(id).required = false;
        });
        document.getElementById('lab-upi-id').required = false;
    }
}

async function submitLabTestPayment(event) {
    event.preventDefault();
    
    if (!window.labTestData) {
        await showCustomAlert('Lab test data not found. Please try again.', 'error', 'Error');
        return;
    }
    
    const firstName = document.getElementById('lab-first-name').value.trim();
    const lastName = document.getElementById('lab-last-name').value.trim();
    const email = document.getElementById('lab-email').value.trim();
    const phone = document.getElementById('lab-phone').value.trim();
    const termsAgreed = document.getElementById('lab-terms-agree').checked;
    const paymentMethodValue = document.querySelector('input[name="lab-payment-method"]:checked')?.value;
    
    const paymentMethodMap = {
        'card': 'credit_card',
        'bank': 'debit_card'
    };
    const paymentMethod = paymentMethodMap[paymentMethodValue] || paymentMethodValue;
    
    if (!firstName || !lastName || !email || !phone || !paymentMethod) {
        await showCustomAlert('Please fill all required fields.', 'warning', 'Missing Information');
        return;
    }
    
    if (!/^[0-9]{10}$/.test(phone)) {
        await showCustomAlert('Please enter a valid 10-digit phone number.', 'warning', 'Invalid Phone');
        return;
    }
    
    if (!termsAgreed) {
        await showCustomAlert('Please agree to the terms to proceed.', 'warning', 'Confirmation Required');
        return;
    }
    
    let cardNumber = '';
    let expiry = '';
    let cvv = '';
    
    if (paymentMethod === 'credit_card') {
        cardNumber = document.getElementById('lab-card-number').value.replace(/\s+/g, '').trim();
        expiry = document.getElementById('lab-card-expiry').value.trim();
        cvv = document.getElementById('lab-card-cvv').value.trim();
        
        if (!/^\d{16}$/.test(cardNumber)) {
            await showCustomAlert('Please enter a valid 16-digit card number.', 'warning', 'Invalid Card');
            return;
        }
        
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
            await showCustomAlert('Please enter expiry in MM/YY format.', 'warning', 'Invalid Expiry');
            return;
        }
        
        if (!/^\d{3}$/.test(cvv)) {
            await showCustomAlert('Please enter a valid 3-digit CVV.', 'warning', 'Invalid CVV');
            return;
        }
    }
    
    try {
        const labTestPaymentData = {
            user_id: window.labTestData.user_id,
            lab_id: window.labTestData.lab_id,
            test_id: window.labTestData.test_id,
            appointment_date: window.labTestData.appointment_date,
            appointment_time: window.labTestData.appointment_time,
            payment_method: paymentMethod,
            patient_name: `${firstName} ${lastName}`,
            patient_email: email,
            patient_phone: phone,
            confirmation_fee: 100,
            payment_details: {
                card_last4: paymentMethod === 'credit_card' ? cardNumber.slice(-4) : null,
                payment_method: paymentMethod
            }
        };
        
        const response = await apiCall('/lab-tests/book-with-payment', 'POST', labTestPaymentData);
        
        closeLabTestPaymentModal();
        
        await showCustomAlert(
            `✅ Lab Test Booked Successfully!\n\nLab: ${response.lab.name}\nTest: ${response.test.name}\nDate: ${response.appointment_date}\nTime: ${response.appointment_time}\nFee Paid: ₹${response.confirmation_fee}\n\nA confirmation email has been sent to ${email}.`,
            'success',
            'Booking Confirmed'
        );
        
        document.getElementById('lab-test-form').reset();
        document.getElementById('lab-time-slots-container').innerHTML = '';
        document.getElementById('lab-payment-confirm').checked = false;
        
        window.labTestData = null;
        
        loadMyLabTests();
    } catch (error) {
        await showCustomAlert(
            `Booking failed: ${error.message || 'Please try again'}`,
            'error',
            'Booking Failed'
        );
    }
}

async function loadMyLabTests() {
    try {
        const userId = localStorage.getItem('user_id');
        if (!userId) {
            const container = document.getElementById('my-lab-tests-container');
            container.innerHTML = `
                <div class="appointments-empty">
                    <i class="fas fa-sign-in-alt"></i>
                    <h3>Please Login</h3>
                    <p>You need to login to view your lab test bookings</p>
                    <button onclick="openAuthModal()">Login Now</button>
                </div>
            `;
            return;
        }
        
        const response = await apiCall(`/lab-tests/${userId}`);
        const labTests = response.lab_tests;
        
        const container = document.getElementById('my-lab-tests-container');
        container.innerHTML = '';
        
        if (labTests && labTests.length > 0) {
            labTests.forEach(booking => {
                const card = document.createElement('div');
                card.className = 'appointment-card';
                const bookingDate = new Date(booking.appointment_date).toLocaleDateString('en-IN');
                
                card.innerHTML = `
                    <div class="appointment-header">
                        <h4><i class="fas fa-flask"></i> ${booking.test_name}</h4>
                        <span class="status-badge ${booking.status}">${booking.status}</span>
                    </div>
                    <div class="appointment-details">
                        <p><i class="fas fa-hospital"></i> <strong>Lab:</strong> ${booking.lab_name}</p>
                        <p><i class="fas fa-map-marker-alt"></i> ${booking.lab_address}</p>
                        <p><i class="fas fa-calendar"></i> <strong>Date:</strong> ${bookingDate}</p>
                        <p><i class="fas fa-clock"></i> <strong>Time:</strong> ${booking.appointment_time}</p>
                        <p><i class="fas fa-rupee-sign"></i> <strong>Fee:</strong> ₹${booking.test_price}</p>
                        <p><i class="fas fa-credit-card"></i> <strong>Payment:</strong> ${booking.payment_status}</p>
                        <p><i class="fas fa-phone"></i> ${booking.lab_phone}</p>
                    </div>
                    <div class="appointment-actions">
                        ${booking.status === 'scheduled' ? `
                            <button onclick="cancelLabTest(${booking.id})" class="cancel-btn">
                                <i class="fas fa-times-circle"></i> Cancel Booking
                            </button>
                        ` : ''}
                    </div>
                `;
                container.appendChild(card);
            });
        } else {
            container.innerHTML = `
                <div class="appointments-empty">
                    <i class="fas fa-flask"></i>
                    <h3>No Lab Tests Booked</h3>
                    <p>Start with a lab test to see your bookings here</p>
                    <button onclick="showPage('lab-tests')">Book Lab Test</button>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading lab tests:', error);
        document.getElementById('my-lab-tests-container').innerHTML = `
            <div class="appointments-empty">
                <i class="fas fa-exclamation-circle"></i>
                <h3>Error Loading Bookings</h3>
                <p>Please try again later</p>
            </div>
        `;
    }
}

async function cancelLabTest(appointmentId) {
    if (!confirm('Are you sure you want to cancel this lab test booking?')) {
        return;
    }
    
    try {
        const userId = localStorage.getItem('user_id');
        if (!userId) {
            showCustomAlert('Please login first', 'error', 'Login Required');
            return;
        }
        
        await apiCall(`/lab-tests/${appointmentId}/cancel`, 'POST', { user_id: userId });
        
        await showCustomAlert('Lab test booking cancelled successfully', 'success', 'Cancelled');
        loadMyLabTests();
    } catch (error) {
        showCustomAlert('Failed to cancel booking: ' + error.message, 'error', 'Error');
    }
}

// Register event listeners for lab test form
window.addEventListener('load', function() {
    const labTestForm = document.getElementById('lab-test-form');
    if (labTestForm) {
        labTestForm.addEventListener('submit', bookLabTest);
    }
    
    const labTestSelect = document.getElementById('lab-test-select');
    const labSelect = document.getElementById('lab-select');
    const labTestDate = document.getElementById('lab-test-date');
    
    if (labTestSelect) {
        labTestSelect.addEventListener('change', getLabAvailableSlots);
    }
    if (labSelect) {
        labSelect.addEventListener('change', getLabAvailableSlots);
    }
    if (labTestDate) {
        labTestDate.addEventListener('change', getLabAvailableSlots);
    }
});


// About Us Modal Functions
function openAboutModal() {
    document.getElementById('about-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeAboutModal() {
    document.getElementById('about-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// FAQ Modal Functions
function openFaqModal() {
    document.getElementById('faq-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeFaqModal() {
    document.getElementById('faq-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// Privacy Policy Modal Functions
function openPrivacyModal() {
    document.getElementById('privacy-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closePrivacyModal() {
    document.getElementById('privacy-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// Contact Modal Functions
function openContactModal() {
    document.getElementById('contact-modal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeContactModal() {
    document.getElementById('contact-modal').classList.remove('open');
    document.body.style.overflow = 'auto';
}

// --- Updated Carousel Logic ---
// Carousel: simple, robust auto-advance every 2 seconds
let currentSlide = 0;
const carouselInner = document.querySelector('.carousel-inner');

function getSlides() {
    return Array.from(document.querySelectorAll('.carousel-item'));
}

function showSlide(index) {
    const slides = getSlides();
    if (!carouselInner || slides.length === 0) return;
    if (index >= slides.length) index = 0;
    if (index < 0) index = slides.length - 1;
    currentSlide = index;
    const offset = -currentSlide * 100;
    carouselInner.style.transform = `translateX(${offset}%)`;
    slides.forEach((slide, i) => slide.classList.toggle('active', i === currentSlide));
}

function moveSlide(n) {
    showSlide(currentSlide + n);
    resetAuto();
}

let autoTimer = setInterval(() => moveSlide(1), 2000);
function resetAuto() {
    clearInterval(autoTimer);
    autoTimer = setInterval(() => moveSlide(1), 2000);
}

document.addEventListener('DOMContentLoaded', () => {
    showSlide(0);
});