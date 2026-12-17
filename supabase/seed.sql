-- Seed data for the NDC National Executive Elections 2026.
-- Verified totals: 36 centres, 276 constituencies, 9,221 delegates,
-- 10,143 spare ballots, 78/34/30 booklets, and 10,250 ballots.

begin;

insert into public.ec_elections (id, name)
values ('00000000-0000-4000-8000-000000000001', 'NDC National Executive Elections 2026');

insert into public.ec_clusters (id, election_id, number, label)
values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 1, 'Ashanti'),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', 2, 'Eastern and Greater Accra'),
  ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000001', 3, 'Greater Accra and Central'),
  ('00000000-0000-4000-8000-000000000014', '00000000-0000-4000-8000-000000000001', 4, 'Bono and Bono East'),
  ('00000000-0000-4000-8000-000000000015', '00000000-0000-4000-8000-000000000001', 5, 'Volta, Oti and Western North'),
  ('00000000-0000-4000-8000-000000000016', '00000000-0000-4000-8000-000000000001', 6, 'Western, Ahafo and North East'),
  ('00000000-0000-4000-8000-000000000017', '00000000-0000-4000-8000-000000000001', 7, 'Northern, Savannah and Upper East'),
  ('00000000-0000-4000-8000-000000000018', '00000000-0000-4000-8000-000000000001', 8, 'Upper East, Upper West and Executive'),
  ('00000000-0000-4000-8000-000000000019', '00000000-0000-4000-8000-000000000001', 9, 'Executive');

with centre_data (
  ordinal, cluster_number, code, name, region, sheet_label, constituencies,
  constituency_count, delegate_count, booklets_100, booklets_50, booklets_25
) as (
  values
    (1,1,'ASH-1','Ashanti Voting Center One','Ashanti','ASHANTI (A)','Afigya Kwabre North|Asawase|Atwima Nwabiagya North|Bekwai|Ejisu|Juaben|Kumawu|Kwadaso|Manso Adubia|Nsuta/Kwamang/Beposo|Old Tafo|Sekyere Afram Plains',12,335,3,1,1),
    (2,1,'ASH-2','Ashanti Voting Center Two','Ashanti','ASHANTI (B)','Afigya Kwabre South|Ahafo Ano South West|Asante Akim Central|Asokwa|Bosome Freho|Bosomtwe|Manhyia North|Manhyia South|Nhyiaeso|Obuasi East|Offinso South|Oforikrom',12,331,3,1,1),
    (3,1,'ASH-3','Ashanti Voting Center Three','Ashanti','ASHANTI (C)','Adansi Asokwa|Afigya Seyere East|Ahafo Ano South East|Atwima Kwanwoma|Atwima Mponua|Atwima Nwabiagya South|Bantama|Effiduase/Asokore|Ejura Sekyedumase|New Edubiase|Suame|Subin',12,331,3,1,1),
    (4,1,'ASH-4','Ashanti Voting Center Four','Ashanti','ASHANTI (D)','Ahafo Ano North|Akrofuom|Asante Akim North|Asante Akim South|Fomena|Kwabre East|Mampong|Manso Nkwanta|Obuasi West|Odotobri|Offinso North',11,308,3,1,0),
    (5,2,'EAS-1','Eastern Voting Center One','Eastern','EASTERN (A)','Abirem|Akim Oda|Akropong|Akwatia|Atiwa West|Fanteakwa South|Kade|Lower Manya Krobo|Lower West Akim|Mpraeso|Suhum',11,301,3,1,0),
    (6,2,'EAS-2','Eastern Voting Center Two','Eastern','EASTERN (B)','Afram Plains South|Asuogyaman|Fanteakwa North|Kwahu East|New Juaben North|New Juaben South|Ofoase/Ayirebi|Okere|Upper Manya Krobo|Upper West Akim|Yilo Krobo',11,298,3,1,0),
    (7,2,'EAS-3','Eastern Voting Center Three','Eastern','EASTERN (C)','Abuakwa North|Abuakwa South|Achiase|Akim Swedru|Akuapem South|Asene/Akroso/Manso|Atiwa East|Ayensuano|Kwahu Afram Plains North|Nkawkaw|Nsawam/Adoagyiri',11,305,3,1,0),
    (8,2,'GAR-1','Greater Accra Voting Center One','Greater Accra','GREATER ACCRA (A)','Ablekuma Central|Ada|Adentan|Anyaa/Sowutuom|Bortianor-Ngleshie Amanfro|Dome/Kwabenya|Domeabra/Obom|Kpone Katamanso|Ledzokuku|Shai-Osudoku|Tema Central|Tema East',12,324,3,1,1),
    (9,3,'GAR-2','Greater Accra Voting Center Two','Greater Accra','GREATER ACCRA (B)','Ablekuma South|Ayawaso Central|Ayawaso East|Ayawaso North|Ayawaso West Wuogon|Madina|Okaikwei Central|Okaikwei South|Sege|Tema West|Weija/Gbawe',11,296,3,1,0),
    (10,3,'GAR-3','Greater Accra Voting Center Three','Greater Accra','GREATER ACCRA (C)','Ablekuma North|Ablekuma West|Amasaman|Ashaiman|Dadekotopon|Korle Klottey|Krowor|Ningo Prampram|Odododiodioo|Okaikwei North|Trobu',11,295,3,0,1),
    (11,3,'CEN-1','Central Voting Center One','Central','CENTRAL (A)','Agona East|Agona West|Ajumako Enyan Esiam|Assin Central|Awutu Senya East|Cape Coast North|Cape Coast South|Effutu|Gomoa Central|Komenda Edina Eguafo Abirem|Twifo Atti Morkwa|Upper Denkyira East',12,336,3,1,1),
    (12,3,'CEN-2','Central Voting Center Two','Central','CENTRAL (B)','Abura/Asebu/Kwamankese|Asikuma/Odoben/Brakwa|Assin North|Assin South|Awutu Senya West|Ekumfi|Gomoa East|Gomoa West|Hemang Lower Denkyira|Mfantseman|Upper Denkyira West',11,307,3,1,0),
    (13,4,'BON-1','Bono Voting Center One','Bono','BONO (A)','Berekum West|Dormaa East|Jaman North|Jaman South|Tain|Wenchi',6,158,1,1,1),
    (14,4,'BON-2','Bono Voting Center Two','Bono','BONO (B)','Banda|Berekum East|Dormaa Central|Dormaa West|Sunyani East|Sunyani West',6,168,1,1,2),
    (15,4,'BOE-1','Bono East Voting Center One','Bono East','BONO EAST (A)','Atebubu/Amantin|Nkoranza North|Pru East|Sene East|Techiman North|Techiman South',6,165,1,1,2),
    (16,4,'BOE-2','Bono East Voting Center Two','Bono East','BONO EAST (B)','Kintampo North|Kintampo South|Nkoranza South|Pru West|Sene West',5,140,1,1,1),
    (17,5,'VOL-1','Volta Voting Center One','Volta','VOLTA (A)','Adaklu|Afadjato South|Akatsi South|Anlo|Ho Central|Ketu North|Kpando|North Dayi|South Tongu',9,252,2,1,2),
    (18,5,'VOL-2','Volta Voting Center Two','Volta','VOLTA (B)','Agotime-Ziope|Akatsi North|Central Tongu|Ho West|Hohoe|Keta|Ketu South|North Tongu|South Dayi',9,252,2,1,2),
    (19,5,'OTI-1','Oti Voting Center One','Oti','OTI','Akan|Biakoye|Buem|Guan|Krachi East|Krachi West|Krachi-Nchumuru|Nkwanta North|Nkwanta South',9,252,1,1,2),
    (20,5,'WN-1','Western North Voting Center One','Western North','WESTERN NORTH','Aowin|Bia East|Bia West|Bibiani-Anhwiaso-Bekwai|Bodi|Juaboso|Sefwi Akontombra|Sefwi Wiawso|Suaman',9,246,2,1,1),
    (21,6,'WES-1','Western Voting Center One','Western','WESTERN (A)','Ellembele|Essikadu-Ketan|Evalue Ajomoro Gwira|Jomoro|Kwesimintsim|Mpohor|Shama|Takoradi|Tarkwa Nsuaem',9,250,2,1,1),
    (22,6,'WES-2','Western Voting Center Two','Western','WESTERN (B)','Ahanta West|Amenfi Central|Amenfi East|Amenfi West|Effia|Prestea Huni-Valley|Sekondi|Wassa East',8,219,2,1,0),
    (23,6,'AHA-1','Ahafo Voting Center One','Ahafo','AHAFO NORTH','Asunafo North|Asunafo South|Asutifi North|Asutifi South|Tano North|Tano South',6,157,1,1,1),
    (24,6,'NE-1','North East Voting Center One','North East','NORTH EAST','Bunkpurugu|Chereponi|Nalerigu/Gambaga|Walewale|Yagaba/Kubori|Yunyoo',6,225,2,1,0),
    (25,7,'NOR-1','Northern Voting Center One','Northern','NORTHERN (A)','Karaga|Kumbungu|Nanton|Saboba|Sagnarigu|Savelugu|Tamale Central|Tamale North|Tamale South',9,247,1,1,1),
    (26,7,'NOR-2','Northern Voting Center Two','Northern','NORTHERN (B)','Bimbilla|Gushegu|Kpandai|Mion|Tatale/Sanguli|Tolon|Wulenssi|Yendi|Zabzugu',9,246,1,1,1),
    (27,7,'SAV-1','Savannah Voting Center One','Savannah','SAVANNA','Bole/Bamboi|Daboya/Mankarigu|Damongo|Salaga North|Salaga South|Sawla Tuna Kalba|Yapei-Kusawgu',7,195,2,0,1),
    (28,7,'UE-1','Upper East Voting Center One','Upper East','UPPER EAST (A)','Bawku Central|Binduri|Bongo|Builsa North|Builsa South|Talensi|Tempane|Zebilla',8,222,2,1,0),
    (29,8,'UE-2','Upper East Voting Center Two','Upper East','UPPER EAST (B)','Bolga East|Bolgatanga Central|Chiana-Paga|Garu|Nabdam|Navrongo Central|Pusiga',7,196,2,0,1),
    (30,8,'UW-1','Upper West Voting Center One','Upper West','UPPER WEST (A)','Lambussie|Nadowli/Kaleo|Sissala East|Sissala West|Wa East|Wa West',6,167,1,1,2),
    (31,8,'UW-2','Upper West Voting Center Two','Upper West','UPPER WEST (B)','Daffiama/Bussie/Issa|Jirapa|Lawra|Nandom|Wa Central',5,126,1,1,0),
    (32,8,'EXE-1','Executive Voting Center One','Executive','EXECUTIVE VOTING CENTRE (1)','Ahafo|Greater Accra|North East',0,524,5,1,2),
    (33,9,'EXE-2','Executive Voting Center Two','Executive','EXECUTIVE VOTING CENTRE (2)','Ashanti|Oti|Savannah',0,360,3,2,0),
    (34,9,'EXE-3','Executive Voting Center Three','Executive','EXECUTIVE VOTING CENTRE (3)','Eastern|Upper West|Western North',0,227,2,1,0),
    (35,9,'EXE-4','Executive Voting Center Four','Executive','EXECUTIVE VOTING CENTRE (4)','Bono|Central|Northern',0,309,3,1,0),
    (36,9,'EXE-5','Executive Voting Center Five','Executive','EXECUTIVE VOTING CENTRE (5)','Bono East|Upper East|Volta|Western',0,151,1,1,1)
)
insert into public.ec_centres (
  id, election_id, cluster_id, code, name, region, sheet_label, constituencies,
  constituency_count, delegate_count, spare_ballot_target,
  booklets_100, booklets_50, booklets_25, ballots_to_centre
)
select
  ('00000000-0000-4000-8000-' || lpad((100 + ordinal)::text, 12, '0'))::uuid,
  '00000000-0000-4000-8000-000000000001'::uuid,
  ('00000000-0000-4000-8000-' || lpad((10 + cluster_number)::text, 12, '0'))::uuid,
  code,
  name,
  region,
  sheet_label,
  string_to_array(constituencies, '|'),
  constituency_count,
  delegate_count,
  case
    when mod(delegate_count * 11, 10) = 5 then floor(delegate_count * 1.1)
    else floor(delegate_count * 1.1 + 0.5)
  end::int,
  booklets_100,
  booklets_50,
  booklets_25,
  booklets_100 * 100 + booklets_50 * 50 + booklets_25 * 25
from centre_data;

insert into public.ec_offices (id, election_id, name, sort_order)
values (
  '00000000-0000-4000-8000-000000000201',
  '00000000-0000-4000-8000-000000000001',
  'National Chairman',
  1
);

insert into public.ec_candidates (id, office_id, full_name, sort_order)
values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'Candidate A', 1),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 'Candidate B', 2),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000201', 'Candidate C', 3);

commit;
