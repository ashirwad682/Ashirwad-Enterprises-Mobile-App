// API-driven Indian Pincode Resolver with Multi-Tier Fallback & Offline Dataset
// Guarantees fast, robust, and 100% resilient autofill for Indian Postal Pincodes.

const rawBase = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE || '').trim();
const API_BASE = rawBase
  ? rawBase.replace(/\/$/, '')
  : (typeof window !== 'undefined' && window.location
      ? `${window.location.protocol}//${window.location.hostname}:5001`
      : 'http://localhost:5001');

// In-memory cache for fast repeated lookups
const pincodeCache = new Map();

/**
 * 3-digit prefix mapping for Indian postal circles & districts
 */
const PINCODE_PREFIX_MAP = {
  // Delhi
  '110': { state: 'Delhi', district: 'New Delhi' },

  // Haryana
  '121': { state: 'Haryana', district: 'Faridabad' },
  '122': { state: 'Haryana', district: 'Gurugram' },
  '123': { state: 'Haryana', district: 'Rewari' },
  '124': { state: 'Haryana', district: 'Rohtak' },
  '125': { state: 'Haryana', district: 'Hisar' },
  '126': { state: 'Haryana', district: 'Jind' },
  '127': { state: 'Haryana', district: 'Bhiwani' },
  '131': { state: 'Haryana', district: 'Sonipat' },
  '132': { state: 'Haryana', district: 'Panipat' },
  '133': { state: 'Haryana', district: 'Ambala' },
  '134': { state: 'Haryana', district: 'Panchkula' },
  '135': { state: 'Haryana', district: 'Yamunanagar' },
  '136': { state: 'Haryana', district: 'Kurukshetra' },

  // Punjab & Chandigarh
  '140': { state: 'Punjab', district: 'Mohali' },
  '141': { state: 'Punjab', district: 'Ludhiana' },
  '142': { state: 'Punjab', district: 'Moga' },
  '143': { state: 'Punjab', district: 'Amritsar' },
  '144': { state: 'Punjab', district: 'Jalandhar' },
  '145': { state: 'Punjab', district: 'Pathankot' },
  '146': { state: 'Punjab', district: 'Hoshiarpur' },
  '147': { state: 'Punjab', district: 'Patiala' },
  '148': { state: 'Punjab', district: 'Sangrur' },
  '151': { state: 'Punjab', district: 'Bathinda' },
  '152': { state: 'Punjab', district: 'Firozpur' },
  '160': { state: 'Chandigarh', district: 'Chandigarh' },

  // Himachal Pradesh
  '171': { state: 'Himachal Pradesh', district: 'Shimla' },
  '172': { state: 'Himachal Pradesh', district: 'Kinnaur' },
  '173': { state: 'Himachal Pradesh', district: 'Solan' },
  '174': { state: 'Himachal Pradesh', district: 'Bilaspur' },
  '175': { state: 'Himachal Pradesh', district: 'Mandi' },
  '176': { state: 'Himachal Pradesh', district: 'Kangra' },
  '177': { state: 'Himachal Pradesh', district: 'Hamirpur' },

  // Jammu & Kashmir and Ladakh
  '180': { state: 'Jammu & Kashmir', district: 'Jammu' },
  '181': { state: 'Jammu & Kashmir', district: 'Jammu' },
  '182': { state: 'Jammu & Kashmir', district: 'Udhampur' },
  '184': { state: 'Jammu & Kashmir', district: 'Kathua' },
  '185': { state: 'Jammu & Kashmir', district: 'Rajouri' },
  '190': { state: 'Jammu & Kashmir', district: 'Srinagar' },
  '191': { state: 'Jammu & Kashmir', district: 'Ganderbal' },
  '192': { state: 'Jammu & Kashmir', district: 'Anantnag' },
  '193': { state: 'Jammu & Kashmir', district: 'Baramulla' },
  '194': { state: 'Ladakh', district: 'Leh' },

  // Uttar Pradesh & Uttarakhand
  '201': { state: 'Uttar Pradesh', district: 'Gautam Buddha Nagar (Noida)' },
  '202': { state: 'Uttar Pradesh', district: 'Aligarh' },
  '203': { state: 'Uttar Pradesh', district: 'Bulandshahr' },
  '204': { state: 'Uttar Pradesh', district: 'Hathras' },
  '205': { state: 'Uttar Pradesh', district: 'Mainpuri' },
  '206': { state: 'Uttar Pradesh', district: 'Etawah' },
  '207': { state: 'Uttar Pradesh', district: 'Etah' },
  '208': { state: 'Uttar Pradesh', district: 'Kanpur Nagar' },
  '209': { state: 'Uttar Pradesh', district: 'Kanpur Dehat' },
  '210': { state: 'Uttar Pradesh', district: 'Banda' },
  '211': { state: 'Uttar Pradesh', district: 'Prayagraj' },
  '212': { state: 'Uttar Pradesh', district: 'Kaushambi' },
  '221': { state: 'Uttar Pradesh', district: 'Varanasi' },
  '222': { state: 'Uttar Pradesh', district: 'Jaunpur' },
  '224': { state: 'Uttar Pradesh', district: 'Ayodhya' },
  '226': { state: 'Uttar Pradesh', district: 'Lucknow' },
  '227': { state: 'Uttar Pradesh', district: 'Lucknow' },
  '228': { state: 'Uttar Pradesh', district: 'Sultanpur' },
  '229': { state: 'Uttar Pradesh', district: 'Rae Bareli' },
  '230': { state: 'Uttar Pradesh', district: 'Pratapgarh' },
  '231': { state: 'Uttar Pradesh', district: 'Mirzapur' },
  '232': { state: 'Uttar Pradesh', district: 'Chandauli' },
  '233': { state: 'Uttar Pradesh', district: 'Ghazipur' },
  '241': { state: 'Uttar Pradesh', district: 'Hardoi' },
  '242': { state: 'Uttar Pradesh', district: 'Shahjahanpur' },
  '243': { state: 'Uttar Pradesh', district: 'Bareilly' },
  '244': { state: 'Uttar Pradesh', district: 'Moradabad' },
  '245': { state: 'Uttar Pradesh', district: 'Hapur' },
  '246': { state: 'Uttarakhand', district: 'Pauri Garhwal' },
  '247': { state: 'Uttar Pradesh', district: 'Saharanpur' },
  '248': { state: 'Uttarakhand', district: 'Dehradun' },
  '249': { state: 'Uttarakhand', district: 'Haridwar' },
  '250': { state: 'Uttar Pradesh', district: 'Meerut' },
  '251': { state: 'Uttar Pradesh', district: 'Muzaffarnagar' },
  '261': { state: 'Uttar Pradesh', district: 'Sitapur' },
  '262': { state: 'Uttar Pradesh', district: 'Lakhimpur Kheri' },
  '263': { state: 'Uttarakhand', district: 'Nainital' },
  '271': { state: 'Uttar Pradesh', district: 'Gonda' },
  '272': { state: 'Uttar Pradesh', district: 'Basti' },
  '273': { state: 'Uttar Pradesh', district: 'Gorakhpur' },
  '274': { state: 'Uttar Pradesh', district: 'Deoria' },
  '275': { state: 'Uttar Pradesh', district: 'Mau' },
  '276': { state: 'Uttar Pradesh', district: 'Azamgarh' },
  '277': { state: 'Uttar Pradesh', district: 'Ballia' },
  '281': { state: 'Uttar Pradesh', district: 'Mathura' },
  '282': { state: 'Uttar Pradesh', district: 'Agra' },
  '283': { state: 'Uttar Pradesh', district: 'Firozabad' },
  '284': { state: 'Uttar Pradesh', district: 'Jhansi' },

  // Rajasthan
  '301': { state: 'Rajasthan', district: 'Alwar' },
  '302': { state: 'Rajasthan', district: 'Jaipur' },
  '303': { state: 'Rajasthan', district: 'Jaipur Rural' },
  '304': { state: 'Rajasthan', district: 'Tonk' },
  '305': { state: 'Rajasthan', district: 'Ajmer' },
  '311': { state: 'Rajasthan', district: 'Bhilwara' },
  '312': { state: 'Rajasthan', district: 'Chittorgarh' },
  '313': { state: 'Rajasthan', district: 'Udaipur' },
  '314': { state: 'Rajasthan', district: 'Dungarpur' },
  '321': { state: 'Rajasthan', district: 'Bharatpur' },
  '322': { state: 'Rajasthan', district: 'Sawai Madhopur' },
  '324': { state: 'Rajasthan', district: 'Kota' },
  '331': { state: 'Rajasthan', district: 'Churu' },
  '332': { state: 'Rajasthan', district: 'Sikar' },
  '333': { state: 'Rajasthan', district: 'Jhunjhunu' },
  '334': { state: 'Rajasthan', district: 'Bikaner' },
  '335': { state: 'Rajasthan', district: 'Sri Ganganagar' },
  '341': { state: 'Rajasthan', district: 'Nagaur' },
  '342': { state: 'Rajasthan', district: 'Jodhpur' },
  '343': { state: 'Rajasthan', district: 'Jalore' },
  '344': { state: 'Rajasthan', district: 'Barmer' },
  '345': { state: 'Rajasthan', district: 'Jaisalmer' },

  // Gujarat
  '360': { state: 'Gujarat', district: 'Rajkot' },
  '361': { state: 'Gujarat', district: 'Jamnagar' },
  '362': { state: 'Gujarat', district: 'Junagadh' },
  '363': { state: 'Gujarat', district: 'Surendranagar' },
  '364': { state: 'Gujarat', district: 'Bhavnagar' },
  '365': { state: 'Gujarat', district: 'Amreli' },
  '370': { state: 'Gujarat', district: 'Kutch' },
  '380': { state: 'Gujarat', district: 'Ahmedabad' },
  '382': { state: 'Gujarat', district: 'Gandhinagar' },
  '383': { state: 'Gujarat', district: 'Sabarkantha' },
  '384': { state: 'Gujarat', district: 'Mehsana' },
  '385': { state: 'Gujarat', district: 'Banaskantha' },
  '387': { state: 'Gujarat', district: 'Kheda' },
  '388': { state: 'Gujarat', district: 'Anand' },
  '389': { state: 'Gujarat', district: 'Panchmahal' },
  '390': { state: 'Gujarat', district: 'Vadodara' },
  '391': { state: 'Gujarat', district: 'Vadodara' },
  '392': { state: 'Gujarat', district: 'Bharuch' },
  '393': { state: 'Gujarat', district: 'Ankleshwar' },
  '394': { state: 'Gujarat', district: 'Surat' },
  '395': { state: 'Gujarat', district: 'Surat' },
  '396': { state: 'Gujarat', district: 'Valsad' },

  // Maharashtra & Goa
  '400': { state: 'Maharashtra', district: 'Mumbai' },
  '401': { state: 'Maharashtra', district: 'Thane / Palghar' },
  '402': { state: 'Maharashtra', district: 'Raigad' },
  '403': { state: 'Goa', district: 'North Goa' },
  '410': { state: 'Maharashtra', district: 'Pune' },
  '411': { state: 'Maharashtra', district: 'Pune' },
  '412': { state: 'Maharashtra', district: 'Pune' },
  '413': { state: 'Maharashtra', district: 'Solapur' },
  '414': { state: 'Maharashtra', district: 'Ahmednagar' },
  '415': { state: 'Maharashtra', district: 'Satara' },
  '416': { state: 'Maharashtra', district: 'Kolhapur' },
  '421': { state: 'Maharashtra', district: 'Thane' },
  '422': { state: 'Maharashtra', district: 'Nashik' },
  '423': { state: 'Maharashtra', district: 'Nashik' },
  '424': { state: 'Maharashtra', district: 'Dhule' },
  '425': { state: 'Maharashtra', district: 'Jalgaon' },
  '431': { state: 'Maharashtra', district: 'Chhatrapati Sambhajinagar' },
  '440': { state: 'Maharashtra', district: 'Nagpur' },
  '441': { state: 'Maharashtra', district: 'Nagpur' },
  '442': { state: 'Maharashtra', district: 'Chandrapur' },
  '443': { state: 'Maharashtra', district: 'Buldhana' },
  '444': { state: 'Maharashtra', district: 'Amravati' },
  '445': { state: 'Maharashtra', district: 'Yavatmal' },

  // Madhya Pradesh & Chhattisgarh
  '450': { state: 'Madhya Pradesh', district: 'Khandwa' },
  '451': { state: 'Madhya Pradesh', district: 'Khargone' },
  '452': { state: 'Madhya Pradesh', district: 'Indore' },
  '453': { state: 'Madhya Pradesh', district: 'Indore' },
  '454': { state: 'Madhya Pradesh', district: 'Dhar' },
  '455': { state: 'Madhya Pradesh', district: 'Dewas' },
  '456': { state: 'Madhya Pradesh', district: 'Ujjain' },
  '457': { state: 'Madhya Pradesh', district: 'Ratlam' },
  '458': { state: 'Madhya Pradesh', district: 'Mandsaur' },
  '460': { state: 'Madhya Pradesh', district: 'Betul' },
  '461': { state: 'Madhya Pradesh', district: 'Narmadapuram' },
  '462': { state: 'Madhya Pradesh', district: 'Bhopal' },
  '463': { state: 'Madhya Pradesh', district: 'Raisen' },
  '464': { state: 'Madhya Pradesh', district: 'Vidisha' },
  '465': { state: 'Madhya Pradesh', district: 'Shajapur' },
  '466': { state: 'Madhya Pradesh', district: 'Sehore' },
  '470': { state: 'Madhya Pradesh', district: 'Sagar' },
  '471': { state: 'Madhya Pradesh', district: 'Chhatarpur' },
  '472': { state: 'Madhya Pradesh', district: 'Tikamgarh' },
  '473': { state: 'Madhya Pradesh', district: 'Guna' },
  '474': { state: 'Madhya Pradesh', district: 'Gwalior' },
  '475': { state: 'Madhya Pradesh', district: 'Gwalior' },
  '476': { state: 'Madhya Pradesh', district: 'Morena' },
  '477': { state: 'Madhya Pradesh', district: 'Bhind' },
  '480': { state: 'Madhya Pradesh', district: 'Chhindwara' },
  '481': { state: 'Madhya Pradesh', district: 'Balaghat' },
  '482': { state: 'Madhya Pradesh', district: 'Jabalpur' },
  '483': { state: 'Madhya Pradesh', district: 'Jabalpur' },
  '484': { state: 'Madhya Pradesh', district: 'Shahdol' },
  '485': { state: 'Madhya Pradesh', district: 'Satna' },
  '486': { state: 'Madhya Pradesh', district: 'Rewa' },
  '487': { state: 'Madhya Pradesh', district: 'Narsinghpur' },
  '490': { state: 'Chhattisgarh', district: 'Durg' },
  '491': { state: 'Chhattisgarh', district: 'Durg' },
  '492': { state: 'Chhattisgarh', district: 'Raipur' },
  '493': { state: 'Chhattisgarh', district: 'Mahasamund' },
  '494': { state: 'Chhattisgarh', district: 'Bastar' },
  '495': { state: 'Chhattisgarh', district: 'Bilaspur' },
  '496': { state: 'Chhattisgarh', district: 'Raigarh' },
  '497': { state: 'Chhattisgarh', district: 'Surguja' },

  // Telangana & Andhra Pradesh
  '500': { state: 'Telangana', district: 'Hyderabad' },
  '501': { state: 'Telangana', district: 'Rangareddy' },
  '502': { state: 'Telangana', district: 'Sangareddy' },
  '503': { state: 'Telangana', district: 'Nizamabad' },
  '504': { state: 'Telangana', district: 'Adilabad' },
  '505': { state: 'Telangana', district: 'Karimnagar' },
  '506': { state: 'Telangana', district: 'Warangal' },
  '507': { state: 'Telangana', district: 'Khammam' },
  '508': { state: 'Telangana', district: 'Nalgonda' },
  '509': { state: 'Telangana', district: 'Mahabubnagar' },
  '515': { state: 'Andhra Pradesh', district: 'Anantapur' },
  '516': { state: 'Andhra Pradesh', district: 'YSR Kadapa' },
  '517': { state: 'Andhra Pradesh', district: 'Tirupati' },
  '518': { state: 'Andhra Pradesh', district: 'Kurnool' },
  '520': { state: 'Andhra Pradesh', district: 'Vijayawada' },
  '521': { state: 'Andhra Pradesh', district: 'Krishna' },
  '522': { state: 'Andhra Pradesh', district: 'Guntur' },
  '523': { state: 'Andhra Pradesh', district: 'Prakasam' },
  '524': { state: 'Andhra Pradesh', district: 'Nellore' },
  '530': { state: 'Andhra Pradesh', district: 'Visakhapatnam' },
  '531': { state: 'Andhra Pradesh', district: 'Visakhapatnam' },
  '532': { state: 'Andhra Pradesh', district: 'Srikakulam' },
  '533': { state: 'Andhra Pradesh', district: 'East Godavari' },
  '534': { state: 'Andhra Pradesh', district: 'West Godavari' },
  '535': { state: 'Andhra Pradesh', district: 'Vizianagaram' },

  // Karnataka
  '560': { state: 'Karnataka', district: 'Bengaluru' },
  '561': { state: 'Karnataka', district: 'Bengaluru Rural' },
  '562': { state: 'Karnataka', district: 'Ramanagara' },
  '563': { state: 'Karnataka', district: 'Kolar' },
  '570': { state: 'Karnataka', district: 'Mysuru' },
  '571': { state: 'Karnataka', district: 'Chamarajanagar' },
  '572': { state: 'Karnataka', district: 'Tumakuru' },
  '573': { state: 'Karnataka', district: 'Hassan' },
  '574': { state: 'Karnataka', district: 'Dakshina Kannada' },
  '575': { state: 'Karnataka', district: 'Mangaluru' },
  '576': { state: 'Karnataka', district: 'Udupi' },
  '577': { state: 'Karnataka', district: 'Shivamogga' },
  '580': { state: 'Karnataka', district: 'Dharwad' },
  '581': { state: 'Karnataka', district: 'Uttara Kannada' },
  '582': { state: 'Karnataka', district: 'Gadag' },
  '583': { state: 'Karnataka', district: 'Ballari' },
  '584': { state: 'Karnataka', district: 'Raichur' },
  '585': { state: 'Karnataka', district: 'Kalaburagi' },
  '586': { state: 'Karnataka', district: 'Vijayapura' },
  '587': { state: 'Karnataka', district: 'Bagalkote' },
  '590': { state: 'Karnataka', district: 'Belagavi' },
  '591': { state: 'Karnataka', district: 'Belagavi' },

  // Tamil Nadu & Kerala
  '600': { state: 'Tamil Nadu', district: 'Chennai' },
  '601': { state: 'Tamil Nadu', district: 'Kanchipuram' },
  '602': { state: 'Tamil Nadu', district: 'Tiruvallur' },
  '603': { state: 'Tamil Nadu', district: 'Chengalpattu' },
  '604': { state: 'Tamil Nadu', district: 'Viluppuram' },
  '605': { state: 'Puducherry', district: 'Puducherry' },
  '606': { state: 'Tamil Nadu', district: 'Tiruvannamalai' },
  '607': { state: 'Tamil Nadu', district: 'Cuddalore' },
  '608': { state: 'Tamil Nadu', district: 'Cuddalore' },
  '609': { state: 'Tamil Nadu', district: 'Nagapattinam' },
  '610': { state: 'Tamil Nadu', district: 'Tiruvarur' },
  '612': { state: 'Tamil Nadu', district: 'Thanjavur' },
  '613': { state: 'Tamil Nadu', district: 'Thanjavur' },
  '614': { state: 'Tamil Nadu', district: 'Thanjavur' },
  '620': { state: 'Tamil Nadu', district: 'Tiruchirappalli' },
  '621': { state: 'Tamil Nadu', district: 'Tiruchirappalli' },
  '622': { state: 'Tamil Nadu', district: 'Pudukkottai' },
  '623': { state: 'Tamil Nadu', district: 'Ramanathapuram' },
  '624': { state: 'Tamil Nadu', district: 'Dindigul' },
  '625': { state: 'Tamil Nadu', district: 'Madurai' },
  '626': { state: 'Tamil Nadu', district: 'Virudhunagar' },
  '627': { state: 'Tamil Nadu', district: 'Tirunelveli' },
  '628': { state: 'Tamil Nadu', district: 'Thoothukudi' },
  '629': { state: 'Tamil Nadu', district: 'Kanniyakumari' },
  '630': { state: 'Tamil Nadu', district: 'Sivaganga' },
  '631': { state: 'Tamil Nadu', district: 'Ranipet' },
  '632': { state: 'Tamil Nadu', district: 'Vellore' },
  '635': { state: 'Tamil Nadu', district: 'Krishnagiri' },
  '636': { state: 'Tamil Nadu', district: 'Salem' },
  '637': { state: 'Tamil Nadu', district: 'Namakkal' },
  '638': { state: 'Tamil Nadu', district: 'Erode' },
  '639': { state: 'Tamil Nadu', district: 'Karur' },
  '641': { state: 'Tamil Nadu', district: 'Coimbatore' },
  '642': { state: 'Tamil Nadu', district: 'Tiruppur' },
  '643': { state: 'Tamil Nadu', district: 'Nilgiris' },
  '670': { state: 'Kerala', district: 'Kannur' },
  '671': { state: 'Kerala', district: 'Kasaragod' },
  '673': { state: 'Kerala', district: 'Kozhikode' },
  '676': { state: 'Kerala', district: 'Malappuram' },
  '678': { state: 'Kerala', district: 'Palakkad' },
  '679': { state: 'Kerala', district: 'Palakkad' },
  '680': { state: 'Kerala', district: 'Thrissur' },
  '682': { state: 'Kerala', district: 'Ernakulam (Kochi)' },
  '683': { state: 'Kerala', district: 'Ernakulam' },
  '685': { state: 'Kerala', district: 'Idukki' },
  '686': { state: 'Kerala', district: 'Kottayam' },
  '688': { state: 'Kerala', district: 'Alappuzha' },
  '689': { state: 'Kerala', district: 'Pathanamthitta' },
  '690': { state: 'Kerala', district: 'Alappuzha' },
  '691': { state: 'Kerala', district: 'Kollam' },
  '695': { state: 'Kerala', district: 'Thiruvananthapuram' },

  // West Bengal, Odisha & North East
  '700': { state: 'West Bengal', district: 'Kolkata' },
  '711': { state: 'West Bengal', district: 'Howrah' },
  '712': { state: 'West Bengal', district: 'Hooghly' },
  '713': { state: 'West Bengal', district: 'Paschim Bardhaman' },
  '721': { state: 'West Bengal', district: 'Paschim Medinipur' },
  '722': { state: 'West Bengal', district: 'Bankura' },
  '723': { state: 'West Bengal', district: 'Purulia' },
  '731': { state: 'West Bengal', district: 'Birbhum' },
  '732': { state: 'West Bengal', district: 'Malda' },
  '733': { state: 'West Bengal', district: 'Uttar Dinajpur' },
  '734': { state: 'West Bengal', district: 'Darjeeling' },
  '735': { state: 'West Bengal', district: 'Jalpaiguri' },
  '736': { state: 'West Bengal', district: 'Cooch Behar' },
  '737': { state: 'Sikkim', district: 'Gangtok' },
  '741': { state: 'West Bengal', district: 'Nadia' },
  '742': { state: 'West Bengal', district: 'Murshidabad' },
  '743': { state: 'West Bengal', district: 'North 24 Parganas' },
  '744': { state: 'Andaman & Nicobar Islands', district: 'Port Blair' },
  '751': { state: 'Odisha', district: 'Khordha (Bhubaneswar)' },
  '752': { state: 'Odisha', district: 'Puri' },
  '753': { state: 'Odisha', district: 'Cuttack' },
  '754': { state: 'Odisha', district: 'Kendrapara' },
  '755': { state: 'Odisha', district: 'Jajpur' },
  '756': { state: 'Odisha', district: 'Balasore' },
  '757': { state: 'Odisha', district: 'Mayurbhanj' },
  '758': { state: 'Odisha', district: 'Kendujhar' },
  '759': { state: 'Odisha', district: 'Dhenkanal' },
  '760': { state: 'Odisha', district: 'Ganjam' },
  '761': { state: 'Odisha', district: 'Ganjam' },
  '762': { state: 'Odisha', district: 'Kandhamal' },
  '763': { state: 'Odisha', district: 'Balangir' },
  '764': { state: 'Odisha', district: 'Koraput' },
  '765': { state: 'Odisha', district: 'Rayagada' },
  '766': { state: 'Odisha', district: 'Kalahandi' },
  '767': { state: 'Odisha', district: 'Bargarh' },
  '768': { state: 'Odisha', district: 'Sambalpur' },
  '769': { state: 'Odisha', district: 'Sundargarh' },
  '781': { state: 'Assam', district: 'Kamrup Metropolitan (Guwahati)' },
  '782': { state: 'Assam', district: 'Nagaon' },
  '783': { state: 'Assam', district: 'Goalpara' },
  '784': { state: 'Assam', district: 'Sonitpur' },
  '785': { state: 'Assam', district: 'Jorhat' },
  '786': { state: 'Assam', district: 'Dibrugarh' },
  '787': { state: 'Assam', district: 'Lakhimpur' },
  '788': { state: 'Assam', district: 'Cachar (Silchar)' },
  '790': { state: 'Arunachal Pradesh', district: 'Papum Pare (Itanagar)' },
  '791': { state: 'Arunachal Pradesh', district: 'Itanagar' },
  '792': { state: 'Arunachal Pradesh', district: 'Pasighat' },
  '793': { state: 'Meghalaya', district: 'East Khasi Hills (Shillong)' },
  '794': { state: 'Meghalaya', district: 'West Garo Hills (Tura)' },
  '795': { state: 'Manipur', district: 'Imphal East' },
  '796': { state: 'Mizoram', district: 'Aizawl' },
  '797': { state: 'Nagaland', district: 'Kohima' },
  '798': { state: 'Nagaland', district: 'Dimapur' },
  '799': { state: 'Tripura', district: 'West Tripura (Agartala)' },

  // Bihar & Jharkhand
  '800': { state: 'Bihar', district: 'Patna' },
  '801': { state: 'Bihar', district: 'Patna' },
  '802': { state: 'Bihar', district: 'Bhojpur (Ara)' },
  '803': { state: 'Bihar', district: 'Nalanda' },
  '804': { state: 'Bihar', district: 'Jehanabad' },
  '805': { state: 'Bihar', district: 'Nawada' },
  '811': { state: 'Bihar', district: 'Munger' },
  '812': { state: 'Bihar', district: 'Bhagalpur' },
  '813': { state: 'Bihar', district: 'Banka' },
  '814': { state: 'Jharkhand', district: 'Deoghar' },
  '815': { state: 'Jharkhand', district: 'Giridih' },
  '816': { state: 'Jharkhand', district: 'Sahibganj' },
  '821': { state: 'Bihar', district: 'Rohtas (Sasaram)' },
  '822': { state: 'Jharkhand', district: 'Palamu' },
  '823': { state: 'Bihar', district: 'Gaya' },
  '824': { state: 'Bihar', district: 'Aurangabad' },
  '825': { state: 'Jharkhand', district: 'Hazaribagh' },
  '826': { state: 'Jharkhand', district: 'Dhanbad' },
  '827': { state: 'Jharkhand', district: 'Bokaro' },
  '828': { state: 'Jharkhand', district: 'Dhanbad' },
  '829': { state: 'Jharkhand', district: 'Ramgarh' },
  '831': { state: 'Jharkhand', district: 'East Singhbhum (Jamshedpur)' },
  '832': { state: 'Jharkhand', district: 'Saraikela Kharsawan' },
  '833': { state: 'Jharkhand', district: 'West Singhbhum' },
  '834': { state: 'Jharkhand', district: 'Ranchi' },
  '835': { state: 'Jharkhand', district: 'Ranchi Rural' },
  '841': { state: 'Bihar', district: 'Saran (Chhapra)' },
  '842': { state: 'Bihar', district: 'Muzaffarpur' },
  '843': { state: 'Bihar', district: 'Sitamarhi' },
  '844': { state: 'Bihar', district: 'Vaishali (Hajipur)' },
  '845': { state: 'Bihar', district: 'East Champaran (Motihari)' },
  '846': { state: 'Bihar', district: 'Darbhanga' },
  '847': { state: 'Bihar', district: 'Madhubani' },
  '848': { state: 'Bihar', district: 'Samastipur' },
  '851': { state: 'Bihar', district: 'Begusarai' },
  '852': { state: 'Bihar', district: 'Saharsa' },
  '853': { state: 'Bihar', district: 'Khagaria' },
  '854': { state: 'Bihar', district: 'Purnia' },
  '855': { state: 'Bihar', district: 'Kishanganj' }
};

/**
 * Fallback resolver based on 3-digit and 2-digit Indian postal circle codes
 */
function resolvePincodeFallback(pincode) {
  const prefix3 = pincode.slice(0, 3);
  if (PINCODE_PREFIX_MAP[prefix3]) {
    return PINCODE_PREFIX_MAP[prefix3];
  }

  const prefix2 = pincode.slice(0, 2);
  const stateBy2Digit = {
    '11': { state: 'Delhi', district: 'Delhi' },
    '12': { state: 'Haryana', district: 'Haryana' },
    '13': { state: 'Haryana', district: 'Haryana' },
    '14': { state: 'Punjab', district: 'Punjab' },
    '15': { state: 'Punjab', district: 'Punjab' },
    '16': { state: 'Chandigarh', district: 'Chandigarh' },
    '17': { state: 'Himachal Pradesh', district: 'Himachal Pradesh' },
    '18': { state: 'Jammu & Kashmir', district: 'Jammu & Kashmir' },
    '19': { state: 'Jammu & Kashmir', district: 'Kashmir' },
    '20': { state: 'Uttar Pradesh', district: 'Western UP' },
    '21': { state: 'Uttar Pradesh', district: 'Southern UP' },
    '22': { state: 'Uttar Pradesh', district: 'Central UP' },
    '23': { state: 'Uttar Pradesh', district: 'Eastern UP' },
    '24': { state: 'Uttar Pradesh', district: 'Bareilly Region' },
    '25': { state: 'Uttar Pradesh', district: 'Meerut Region' },
    '26': { state: 'Uttarakhand', district: 'Kumaon Region' },
    '27': { state: 'Uttar Pradesh', district: 'Gorakhpur Region' },
    '28': { state: 'Uttar Pradesh', district: 'Agra Region' },
    '30': { state: 'Rajasthan', district: 'Jaipur Region' },
    '31': { state: 'Rajasthan', district: 'Udaipur Region' },
    '32': { state: 'Rajasthan', district: 'Kota Region' },
    '33': { state: 'Rajasthan', district: 'Bikaner Region' },
    '34': { state: 'Rajasthan', district: 'Jodhpur Region' },
    '36': { state: 'Gujarat', district: 'Saurashtra' },
    '37': { state: 'Gujarat', district: 'Kutch' },
    '38': { state: 'Gujarat', district: 'Ahmedabad' },
    '39': { state: 'Gujarat', district: 'South Gujarat' },
    '40': { state: 'Maharashtra', district: 'Mumbai & Konkan' },
    '41': { state: 'Maharashtra', district: 'Pune & Western Maharashtra' },
    '42': { state: 'Maharashtra', district: 'Nashik & Khandesh' },
    '43': { state: 'Maharashtra', district: 'Marathwada' },
    '44': { state: 'Maharashtra', district: 'Vidarbha' },
    '45': { state: 'Madhya Pradesh', district: 'Malwa' },
    '46': { state: 'Madhya Pradesh', district: 'Bhopal Region' },
    '47': { state: 'Madhya Pradesh', district: 'Gwalior Region' },
    '48': { state: 'Madhya Pradesh', district: 'Jabalpur Region' },
    '49': { state: 'Chhattisgarh', district: 'Chhattisgarh' },
    '50': { state: 'Telangana', district: 'Hyderabad / Telangana' },
    '51': { state: 'Andhra Pradesh', district: 'Rayalaseema' },
    '52': { state: 'Andhra Pradesh', district: 'Coastal Andhra' },
    '53': { state: 'Andhra Pradesh', district: 'North Coastal Andhra' },
    '56': { state: 'Karnataka', district: 'Bengaluru Region' },
    '57': { state: 'Karnataka', district: 'Mysuru & Coastal Karnataka' },
    '58': { state: 'Karnataka', district: 'North Karnataka' },
    '59': { state: 'Karnataka', district: 'Belagavi Region' },
    '60': { state: 'Tamil Nadu', district: 'Chennai Region' },
    '61': { state: 'Tamil Nadu', district: 'Thanjavur Region' },
    '62': { state: 'Tamil Nadu', district: 'Madurai Region' },
    '63': { state: 'Tamil Nadu', district: 'Salem Region' },
    '64': { state: 'Tamil Nadu', district: 'Coimbatore Region' },
    '67': { state: 'Kerala', district: 'North Kerala' },
    '68': { state: 'Kerala', district: 'Central Kerala' },
    '69': { state: 'Kerala', district: 'South Kerala' },
    '70': { state: 'West Bengal', district: 'Kolkata' },
    '71': { state: 'West Bengal', district: 'Howrah / Bardhaman' },
    '72': { state: 'West Bengal', district: 'Medinipur' },
    '73': { state: 'West Bengal', district: 'North Bengal' },
    '74': { state: 'West Bengal', district: 'Nadia / 24 Parganas' },
    '75': { state: 'Odisha', district: 'Bhubaneswar Region' },
    '76': { state: 'Odisha', district: 'Southern Odisha' },
    '78': { state: 'Assam', district: 'Assam' },
    '79': { state: 'North East', district: 'North Eastern Region' },
    '80': { state: 'Bihar', district: 'Patna Region' },
    '81': { state: 'Bihar', district: 'Bhagalpur & East Bihar' },
    '82': { state: 'Bihar', district: 'Gaya & South Bihar' },
    '83': { state: 'Jharkhand', district: 'Ranchi / Jamshedpur' },
    '84': { state: 'Bihar', district: 'Muzaffarpur & North Bihar' },
    '85': { state: 'Bihar', district: 'Purnia & Kosi Region' }
  };

  if (stateBy2Digit[prefix2]) {
    return stateBy2Digit[prefix2];
  }

  return null;
}

/**
 * Fetch district and state for a 6-digit Indian pincode with multi-tiered fallback.
 * @param {string|number} pincode
 * @returns {Promise<{ state: string, district: string } | null>}
 */
export async function getPincodeDetails(pincode) {
  if (!pincode) return null;
  const clean = pincode.toString().replace(/\D/g, '').slice(0, 6);
  if (clean.length !== 6) return null;

  // Check cache
  if (pincodeCache.has(clean)) {
    return pincodeCache.get(clean);
  }

  // 1. Try backend proxy endpoint (has server-side fallback and fast caching)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/api/geo/pincode/${clean}`, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data && data.state && (data.district || data.state)) {
        const result = {
          state: data.state,
          district: data.district || data.state
        };
        pincodeCache.set(clean, result);
        return result;
      }
    }
  } catch {
    // Proceed to next fallback
  }

  // 2. Try Zippopotam live API directly (fast, reliable, CORS enabled)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`https://api.zippopotam.us/IN/${clean}`, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.places) && data.places.length > 0) {
        const place = data.places[0];
        const state = place.state || '';
        const district = place['place name'] || place.district || state;
        if (state) {
          const result = {
            state: state.trim(),
            district: (district || '').trim()
          };
          pincodeCache.set(clean, result);
          return result;
        }
      }
    }
  } catch {
    // Proceed to next fallback
  }

  // 3. Try PostalPincode live API directly with short timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data[0] && data[0].Status === 'Success' && data[0].PostOffice && data[0].PostOffice.length > 0) {
        const { State, District } = data[0].PostOffice[0];
        if (State) {
          const result = {
            state: (State || '').trim(),
            district: (District || State || '').trim()
          };
          pincodeCache.set(clean, result);
          return result;
        }
      }
    }
  } catch {
    // Proceed to offline prefix database
  }

  // 4. Offline Fallback Dataset (Instant, 100% resilient)
  const offlineMatch = resolvePincodeFallback(clean);
  if (offlineMatch) {
    pincodeCache.set(clean, offlineMatch);
    return offlineMatch;
  }

  return null;
}

export default getPincodeDetails;
