export interface PhilippineLocationItem {
  province: string;
  cities: {
    name: string;
    barangays: string[];
  }[];
}

export const PHILIPPINE_LOCATIONS: PhilippineLocationItem[] = [
  {
    province: "Bohol",
    cities: [
      {
        name: "Tagbilaran City",
        barangays: ["Cogon", "Poblacion I", "Poblacion II", "Poblacion III", "Bool", "Dampas", "Mansasa", "Ubujan"],
      },
      {
        name: "Panglao",
        barangays: ["Tawala", "Alona", "Bolod", "Libaong", "Danaong", "Doljo", "Bil-isan"],
      },
      {
        name: "Dauis",
        barangays: ["Bingag", "San Isidro", "Songculan", "Tabalong", "Mariveles", "Totolan"],
      },
    ],
  },
  {
    province: "Cebu",
    cities: [
      {
        name: "Cebu City",
        barangays: ["Lahug", "Kasambagan", "Mabolo", "Banilad", "Guadalupe", "Zapatera", "Capitol Site", "Kamputhaw"],
      },
      {
        name: "Mandaue City",
        barangays: ["Subangdaku", "Tipolo", "Banilad", "Bakilid", "Centro", "Guizo", "Mantuyong"],
      },
      {
        name: "Lapu-Lapu City",
        barangays: ["Punta Engaño", "Maribago", "Mactan", "Basak", "Agus", "Subabasbas"],
      },
    ],
  },
  {
    province: "Metro Manila",
    cities: [
      {
        name: "Makati City",
        barangays: ["Legazpi Village", "Salcedo Village", "Poblacion", "San Lorenzo", "Bel-Air", "Urdaneta", "Guadalupe Viejo"],
      },
      {
        name: "Taguig City (BGC)",
        barangays: ["Fort Bonifacio", "Bonifacio Global City", "Uptown", "High Street South", "Pinagsama", "Western Bicutan"],
      },
      {
        name: "City of Manila",
        barangays: ["Intramuros", "Malate", "Ermita", "Binondo", "San Miguel", "Paco", "Santa Cruz"],
      },
      {
        name: "Pasig City",
        barangays: ["Kapitolyo", "San Antonio", "Ortigas Center", "Ugong", "Maybunga", "Caniogan"],
      },
      {
        name: "Quezon City",
        barangays: ["Diliman", "Teacher's Village", "Tomas Morato", "New Manila", "Cubao", "South Triangle"],
      },
    ],
  },
  {
    province: "Negros Oriental",
    cities: [
      {
        name: "Dumaguete City",
        barangays: ["Rizal Boulevard", "Piapi", "Bantayan", "Daro", "Poblacion 1", "Poblacion 2"],
      },
      {
        name: "Valencia",
        barangays: ["Poblacion", "Pulangbato", "Malabo", "Liptong"],
      },
    ],
  },
  {
    province: "Pampanga",
    cities: [
      {
        name: "Angeles City",
        barangays: ["Balibago", "Cutcut", "Anunas", "Malabanias", "Pampang"],
      },
      {
        name: "San Fernando",
        barangays: ["Dolores", "San Jose", "Telabastagan", "Sindalan"],
      },
    ],
  },
];

export const PROVINCE_NAMES = PHILIPPINE_LOCATIONS.map((loc) => loc.province);

export function getCitiesForProvince(provinceName: string): string[] {
  const prov = PHILIPPINE_LOCATIONS.find((p) => p.province.toLowerCase() === provinceName.toLowerCase());
  return prov ? prov.cities.map((c) => c.name) : [];
}

export function getBarangaysForCity(provinceName: string, cityName: string): string[] {
  const prov = PHILIPPINE_LOCATIONS.find((p) => p.province.toLowerCase() === provinceName.toLowerCase());
  if (!prov) return [];
  const city = prov.cities.find((c) => c.name.toLowerCase() === cityName.toLowerCase());
  return city ? city.barangays : [];
}

