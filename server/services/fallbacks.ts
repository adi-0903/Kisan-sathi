export function getFallbackDistricts(state: string): string[] {
  const norm = (state || "").toLowerCase();
  if (norm.includes("punjab")) return ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Hoshiarpur", "Gurdaspur", "Pathankot", "Moga", "Sangrur", "Firozpur", "Rupnagar", "Sahibzada Ajit Singh Nagar"];
  if (norm.includes("haryana")) return ["Gurugram", "Faridabad", "Karnal", "Ambala", "Hisar", "Rohtak", "Panipat", "Sonipat", "Sirsa", "Panchkula", "Kurukshetra", "Yamunanagar"];
  if (norm.includes("uttar pradesh")) return ["Lucknow", "Kanpur Nagar", "Varanasi", "Agra", "Meerut", "Prayagraj", "Bareilly", "Aligarh", "Gorakhpur", "Gautam Buddha Nagar", "Ghaziabad", "Mathura"];
  if (norm.includes("rajasthan")) return ["Jaipur", "Jodhpur", "Kota", "Bikaner", "Udaipur", "Ajmer", "Bhilwara", "Alwar", "Sikar", "Sri Ganganagar", "Chittorgarh"];
  if (norm.includes("gujarat")) return ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar", "Jamnagar", "Anand", "Mehsana", "Gandhinagar", "Bharuch", "Valsad"];
  if (norm.includes("maharashtra")) return ["Mumbai", "Pune", "Nagpur", "Thane", "Nashik", "Aurangabad", "Solapur", "Amravati", "Kolhapur", "Sangli", "Satara"];
  if (norm.includes("madhya pradesh")) return ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain", "Sagar", "Dewas", "Satna", "Ratlam", "Rewa"];
  if (norm.includes("bihar")) return ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Purnia", "Darbhanga", "Ara", "Begusarai", "Katihar", "Munger"];
  return ["Central District", "East District", "West District", "North District", "South District"];
}

export function getFallbackTehsils(state: string, district?: string): string[] {
  const distNorm = (district || "").toLowerCase();
  if (distNorm.includes("ludhiana")) return ["Ludhiana East", "Ludhiana West", "Khanna", "Jagraon", "Samrala", "Payal", "Raikot"];
  if (distNorm.includes("amritsar")) return ["Amritsar-I", "Amritsar-II", "Ajnala", "Baba Bakala"];
  if (distNorm.includes("gurugram")) return ["Gurugram", "Sohna", "Pataudi", "Farrukhnagar"];
  if (distNorm.includes("jaipur")) return ["Jaipur", "Sanganer", "Amer", "Chomu", "Phulera", "Kotputli"];
  if (distNorm.includes("lucknow")) return ["Lucknow", "Malihabad", "Bakshi Ka Talab", "Mohanlalganj"];

  const norm = (state || "").toLowerCase();
  if (norm.includes("punjab")) return ["Khanna", "Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Sangrur", "Pathankot", "Moga", "Abohar"];
  if (norm.includes("haryana")) return ["Karnal", "Ambala", "Hisar", "Rohtak", "Panipat", "Sonipat", "Gurugram", "Faridabad", "Sirsa", "Yamunanagar"];
  if (norm.includes("uttar pradesh")) return ["Lucknow", "Kanpur", "Varanasi", "Agra", "Meerut", "Prayagraj", "Bareilly", "Aligarh", "Gorakhpur", "Noida"];
  if (norm.includes("rajasthan")) return ["Jaipur", "Jodhpur", "Kota", "Bikaner", "Udaipur", "Ajmer", "Bhilwara", "Alwar", "Sikar", "Sri Ganganagar"];
  
  return ["District Headquarters", "Tehsil Center", "City Center", "Rural Taluk", "Sub-District Central"];
}

export function getFallbackPincodes(state: string, city: string): string[] {
  const norm = (city || "").toLowerCase();
  if (norm.includes("khanna")) return ["141401", "141402"];
  if (norm.includes("ludhiana")) return ["141001", "141002", "141003", "141008"];
  if (norm.includes("amritsar")) return ["143001", "143002", "143006"];
  if (norm.includes("jalandhar")) return ["144001", "144002", "144003"];
  if (norm.includes("patiala")) return ["147001", "147002", "147004"];
  if (norm.includes("bathinda")) return ["151001", "151003", "151005"];
  return ["141401", "141001", "143001", "110001", "400001"];
}

export const STATES_OF_INDIA = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", 
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", 
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", 
  "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", 
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
];
