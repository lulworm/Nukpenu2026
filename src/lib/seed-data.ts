export const ELECTION_NAME = "NDC National Executive Elections 2026";

export const NATIONAL_TOTALS = {
  centres: 36,
  constituencies: 276,
  delegates: 9221,
  spareBallotTarget: 10143,
  booklets100: 78,
  booklets50: 34,
  booklets25: 30,
  ballots: 10250,
} as const;

export const CLUSTERS = [
  { number: 1, label: "Ashanti" },
  { number: 2, label: "Eastern and Greater Accra" },
  { number: 3, label: "Greater Accra and Central" },
  { number: 4, label: "Bono and Bono East" },
  { number: 5, label: "Volta, Oti and Western North" },
  { number: 6, label: "Western, Ahafo and North East" },
  { number: 7, label: "Northern, Savannah and Upper East" },
  { number: 8, label: "Upper East, Upper West and Executive" },
  { number: 9, label: "Executive" },
] as const;

export type CentreSeed = {
  clusterNumber: number;
  code: string;
  name: string;
  region: string;
  sheetLabel: string;
  constituencies: string[];
  constituencyCount: number;
  delegateCount: number;
  booklets100: number;
  booklets50: number;
  booklets25: number;
  spareBallotTarget: number;
  ballotsToCentre: number;
};

export function spareBallotTarget(delegates: number): number {
  const target = Number((delegates * 1.1).toFixed(10));
  const floor = Math.floor(target);
  return target - floor === 0.5 ? floor : Math.floor(target + 0.5);
}

type CentreInput = Omit<CentreSeed, "spareBallotTarget" | "ballotsToCentre">;

const centre = (input: CentreInput): CentreSeed => ({
  ...input,
  spareBallotTarget: spareBallotTarget(input.delegateCount),
  ballotsToCentre:
    input.booklets100 * 100 + input.booklets50 * 50 + input.booklets25 * 25,
});

export const CENTRES: CentreSeed[] = [
  centre({ clusterNumber: 1, code: "ASH-1", name: "Ashanti Voting Center One", region: "Ashanti", sheetLabel: "ASHANTI (A)", constituencies: ["Afigya Kwabre North", "Asawase", "Atwima Nwabiagya North", "Bekwai", "Ejisu", "Juaben", "Kumawu", "Kwadaso", "Manso Adubia", "Nsuta/Kwamang/Beposo", "Old Tafo", "Sekyere Afram Plains"], constituencyCount: 12, delegateCount: 335, booklets100: 3, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 1, code: "ASH-2", name: "Ashanti Voting Center Two", region: "Ashanti", sheetLabel: "ASHANTI (B)", constituencies: ["Afigya Kwabre South", "Ahafo Ano South West", "Asante Akim Central", "Asokwa", "Bosome Freho", "Bosomtwe", "Manhyia North", "Manhyia South", "Nhyiaeso", "Obuasi East", "Offinso South", "Oforikrom"], constituencyCount: 12, delegateCount: 331, booklets100: 3, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 1, code: "ASH-3", name: "Ashanti Voting Center Three", region: "Ashanti", sheetLabel: "ASHANTI (C)", constituencies: ["Adansi Asokwa", "Afigya Seyere East", "Ahafo Ano South East", "Atwima Kwanwoma", "Atwima Mponua", "Atwima Nwabiagya South", "Bantama", "Effiduase/Asokore", "Ejura Sekyedumase", "New Edubiase", "Suame", "Subin"], constituencyCount: 12, delegateCount: 331, booklets100: 3, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 1, code: "ASH-4", name: "Ashanti Voting Center Four", region: "Ashanti", sheetLabel: "ASHANTI (D)", constituencies: ["Ahafo Ano North", "Akrofuom", "Asante Akim North", "Asante Akim South", "Fomena", "Kwabre East", "Mampong", "Manso Nkwanta", "Obuasi West", "Odotobri", "Offinso North"], constituencyCount: 11, delegateCount: 308, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 2, code: "EAS-1", name: "Eastern Voting Center One", region: "Eastern", sheetLabel: "EASTERN (A)", constituencies: ["Abirem", "Akim Oda", "Akropong", "Akwatia", "Atiwa West", "Fanteakwa South", "Kade", "Lower Manya Krobo", "Lower West Akim", "Mpraeso", "Suhum"], constituencyCount: 11, delegateCount: 301, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 2, code: "EAS-2", name: "Eastern Voting Center Two", region: "Eastern", sheetLabel: "EASTERN (B)", constituencies: ["Afram Plains South", "Asuogyaman", "Fanteakwa North", "Kwahu East", "New Juaben North", "New Juaben South", "Ofoase/Ayirebi", "Okere", "Upper Manya Krobo", "Upper West Akim", "Yilo Krobo"], constituencyCount: 11, delegateCount: 298, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 2, code: "EAS-3", name: "Eastern Voting Center Three", region: "Eastern", sheetLabel: "EASTERN (C)", constituencies: ["Abuakwa North", "Abuakwa South", "Achiase", "Akim Swedru", "Akuapem South", "Asene/Akroso/Manso", "Atiwa East", "Ayensuano", "Kwahu Afram Plains North", "Nkawkaw", "Nsawam/Adoagyiri"], constituencyCount: 11, delegateCount: 305, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 2, code: "GAR-1", name: "Greater Accra Voting Center One", region: "Greater Accra", sheetLabel: "GREATER ACCRA (A)", constituencies: ["Ablekuma Central", "Ada", "Adentan", "Anyaa/Sowutuom", "Bortianor-Ngleshie Amanfro", "Dome/Kwabenya", "Domeabra/Obom", "Kpone Katamanso", "Ledzokuku", "Shai-Osudoku", "Tema Central", "Tema East"], constituencyCount: 12, delegateCount: 324, booklets100: 3, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 3, code: "GAR-2", name: "Greater Accra Voting Center Two", region: "Greater Accra", sheetLabel: "GREATER ACCRA (B)", constituencies: ["Ablekuma South", "Ayawaso Central", "Ayawaso East", "Ayawaso North", "Ayawaso West Wuogon", "Madina", "Okaikwei Central", "Okaikwei South", "Sege", "Tema West", "Weija/Gbawe"], constituencyCount: 11, delegateCount: 296, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 3, code: "GAR-3", name: "Greater Accra Voting Center Three", region: "Greater Accra", sheetLabel: "GREATER ACCRA (C)", constituencies: ["Ablekuma North", "Ablekuma West", "Amasaman", "Ashaiman", "Dadekotopon", "Korle Klottey", "Krowor", "Ningo Prampram", "Odododiodioo", "Okaikwei North", "Trobu"], constituencyCount: 11, delegateCount: 295, booklets100: 3, booklets50: 0, booklets25: 1 }),
  centre({ clusterNumber: 3, code: "CEN-1", name: "Central Voting Center One", region: "Central", sheetLabel: "CENTRAL (A)", constituencies: ["Agona East", "Agona West", "Ajumako Enyan Esiam", "Assin Central", "Awutu Senya East", "Cape Coast North", "Cape Coast South", "Effutu", "Gomoa Central", "Komenda Edina Eguafo Abirem", "Twifo Atti Morkwa", "Upper Denkyira East"], constituencyCount: 12, delegateCount: 336, booklets100: 3, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 3, code: "CEN-2", name: "Central Voting Center Two", region: "Central", sheetLabel: "CENTRAL (B)", constituencies: ["Abura/Asebu/Kwamankese", "Asikuma/Odoben/Brakwa", "Assin North", "Assin South", "Awutu Senya West", "Ekumfi", "Gomoa East", "Gomoa West", "Hemang Lower Denkyira", "Mfantseman", "Upper Denkyira West"], constituencyCount: 11, delegateCount: 307, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 4, code: "BON-1", name: "Bono Voting Center One", region: "Bono", sheetLabel: "BONO (A)", constituencies: ["Berekum West", "Dormaa East", "Jaman North", "Jaman South", "Tain", "Wenchi"], constituencyCount: 6, delegateCount: 158, booklets100: 1, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 4, code: "BON-2", name: "Bono Voting Center Two", region: "Bono", sheetLabel: "BONO (B)", constituencies: ["Banda", "Berekum East", "Dormaa Central", "Dormaa West", "Sunyani East", "Sunyani West"], constituencyCount: 6, delegateCount: 168, booklets100: 1, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 4, code: "BOE-1", name: "Bono East Voting Center One", region: "Bono East", sheetLabel: "BONO EAST (A)", constituencies: ["Atebubu/Amantin", "Nkoranza North", "Pru East", "Sene East", "Techiman North", "Techiman South"], constituencyCount: 6, delegateCount: 165, booklets100: 1, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 4, code: "BOE-2", name: "Bono East Voting Center Two", region: "Bono East", sheetLabel: "BONO EAST (B)", constituencies: ["Kintampo North", "Kintampo South", "Nkoranza South", "Pru West", "Sene West"], constituencyCount: 5, delegateCount: 140, booklets100: 1, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 5, code: "VOL-1", name: "Volta Voting Center One", region: "Volta", sheetLabel: "VOLTA (A)", constituencies: ["Adaklu", "Afadjato South", "Akatsi South", "Anlo", "Ho Central", "Ketu North", "Kpando", "North Dayi", "South Tongu"], constituencyCount: 9, delegateCount: 252, booklets100: 2, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 5, code: "VOL-2", name: "Volta Voting Center Two", region: "Volta", sheetLabel: "VOLTA (B)", constituencies: ["Agotime-Ziope", "Akatsi North", "Central Tongu", "Ho West", "Hohoe", "Keta", "Ketu South", "North Tongu", "South Dayi"], constituencyCount: 9, delegateCount: 252, booklets100: 2, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 5, code: "OTI-1", name: "Oti Voting Center One", region: "Oti", sheetLabel: "OTI", constituencies: ["Akan", "Biakoye", "Buem", "Guan", "Krachi East", "Krachi West", "Krachi-Nchumuru", "Nkwanta North", "Nkwanta South"], constituencyCount: 9, delegateCount: 252, booklets100: 1, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 5, code: "WN-1", name: "Western North Voting Center One", region: "Western North", sheetLabel: "WESTERN NORTH", constituencies: ["Aowin", "Bia East", "Bia West", "Bibiani-Anhwiaso-Bekwai", "Bodi", "Juaboso", "Sefwi Akontombra", "Sefwi Wiawso", "Suaman"], constituencyCount: 9, delegateCount: 246, booklets100: 2, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 6, code: "WES-1", name: "Western Voting Center One", region: "Western", sheetLabel: "WESTERN (A)", constituencies: ["Ellembele", "Essikadu-Ketan", "Evalue Ajomoro Gwira", "Jomoro", "Kwesimintsim", "Mpohor", "Shama", "Takoradi", "Tarkwa Nsuaem"], constituencyCount: 9, delegateCount: 250, booklets100: 2, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 6, code: "WES-2", name: "Western Voting Center Two", region: "Western", sheetLabel: "WESTERN (B)", constituencies: ["Ahanta West", "Amenfi Central", "Amenfi East", "Amenfi West", "Effia", "Prestea Huni-Valley", "Sekondi", "Wassa East"], constituencyCount: 8, delegateCount: 219, booklets100: 2, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 6, code: "AHA-1", name: "Ahafo Voting Center One", region: "Ahafo", sheetLabel: "AHAFO NORTH", constituencies: ["Asunafo North", "Asunafo South", "Asutifi North", "Asutifi South", "Tano North", "Tano South"], constituencyCount: 6, delegateCount: 157, booklets100: 1, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 6, code: "NE-1", name: "North East Voting Center One", region: "North East", sheetLabel: "NORTH EAST", constituencies: ["Bunkpurugu", "Chereponi", "Nalerigu/Gambaga", "Walewale", "Yagaba/Kubori", "Yunyoo"], constituencyCount: 6, delegateCount: 225, booklets100: 2, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 7, code: "NOR-1", name: "Northern Voting Center One", region: "Northern", sheetLabel: "NORTHERN (A)", constituencies: ["Karaga", "Kumbungu", "Nanton", "Saboba", "Sagnarigu", "Savelugu", "Tamale Central", "Tamale North", "Tamale South"], constituencyCount: 9, delegateCount: 247, booklets100: 1, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 7, code: "NOR-2", name: "Northern Voting Center Two", region: "Northern", sheetLabel: "NORTHERN (B)", constituencies: ["Bimbilla", "Gushegu", "Kpandai", "Mion", "Tatale/Sanguli", "Tolon", "Wulenssi", "Yendi", "Zabzugu"], constituencyCount: 9, delegateCount: 246, booklets100: 1, booklets50: 1, booklets25: 1 }),
  centre({ clusterNumber: 7, code: "SAV-1", name: "Savannah Voting Center One", region: "Savannah", sheetLabel: "SAVANNA", constituencies: ["Bole/Bamboi", "Daboya/Mankarigu", "Damongo", "Salaga North", "Salaga South", "Sawla Tuna Kalba", "Yapei-Kusawgu"], constituencyCount: 7, delegateCount: 195, booklets100: 2, booklets50: 0, booklets25: 1 }),
  centre({ clusterNumber: 7, code: "UE-1", name: "Upper East Voting Center One", region: "Upper East", sheetLabel: "UPPER EAST (A)", constituencies: ["Bawku Central", "Binduri", "Bongo", "Builsa North", "Builsa South", "Talensi", "Tempane", "Zebilla"], constituencyCount: 8, delegateCount: 222, booklets100: 2, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 8, code: "UE-2", name: "Upper East Voting Center Two", region: "Upper East", sheetLabel: "UPPER EAST (B)", constituencies: ["Bolga East", "Bolgatanga Central", "Chiana-Paga", "Garu", "Nabdam", "Navrongo Central", "Pusiga"], constituencyCount: 7, delegateCount: 196, booklets100: 2, booklets50: 0, booklets25: 1 }),
  centre({ clusterNumber: 8, code: "UW-1", name: "Upper West Voting Center One", region: "Upper West", sheetLabel: "UPPER WEST (A)", constituencies: ["Lambussie", "Nadowli/Kaleo", "Sissala East", "Sissala West", "Wa East", "Wa West"], constituencyCount: 6, delegateCount: 167, booklets100: 1, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 8, code: "UW-2", name: "Upper West Voting Center Two", region: "Upper West", sheetLabel: "UPPER WEST (B)", constituencies: ["Daffiama/Bussie/Issa", "Jirapa", "Lawra", "Nandom", "Wa Central"], constituencyCount: 5, delegateCount: 126, booklets100: 1, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 8, code: "EXE-1", name: "Executive Voting Center One", region: "Executive", sheetLabel: "EXECUTIVE VOTING CENTRE (1)", constituencies: ["Ahafo", "Greater Accra", "North East"], constituencyCount: 0, delegateCount: 524, booklets100: 5, booklets50: 1, booklets25: 2 }),
  centre({ clusterNumber: 9, code: "EXE-2", name: "Executive Voting Center Two", region: "Executive", sheetLabel: "EXECUTIVE VOTING CENTRE (2)", constituencies: ["Ashanti", "Oti", "Savannah"], constituencyCount: 0, delegateCount: 360, booklets100: 3, booklets50: 2, booklets25: 0 }),
  centre({ clusterNumber: 9, code: "EXE-3", name: "Executive Voting Center Three", region: "Executive", sheetLabel: "EXECUTIVE VOTING CENTRE (3)", constituencies: ["Eastern", "Upper West", "Western North"], constituencyCount: 0, delegateCount: 227, booklets100: 2, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 9, code: "EXE-4", name: "Executive Voting Center Four", region: "Executive", sheetLabel: "EXECUTIVE VOTING CENTRE (4)", constituencies: ["Bono", "Central", "Northern"], constituencyCount: 0, delegateCount: 309, booklets100: 3, booklets50: 1, booklets25: 0 }),
  centre({ clusterNumber: 9, code: "EXE-5", name: "Executive Voting Center Five", region: "Executive", sheetLabel: "EXECUTIVE VOTING CENTRE (5)", constituencies: ["Bono East", "Upper East", "Volta", "Western"], constituencyCount: 0, delegateCount: 151, booklets100: 1, booklets50: 1, booklets25: 1 }),
];
