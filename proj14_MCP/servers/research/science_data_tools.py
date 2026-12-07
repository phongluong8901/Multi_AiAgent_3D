import xml.etree.ElementTree as ET
from urllib.parse import quote_plus
import requests
from research_tools import UA


def register_science_data_tools(mcp):
    @mcp.tool()
    def res_pubchem_compound_info(name: str) -> dict:
        """Tra cuu thong tin hop chat hoa hoc (cong thuc, khoi luong phan tu, SMILES, IUPAC) tren PubChem."""
        url = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{quote_plus(name.strip())}/property/MolecularFormula,MolecularWeight,CanonicalSMILES,IUPACName/JSON"
        r = requests.get(url, headers=UA, timeout=15)
        r.raise_for_status()
        props = r.json().get("PropertyTable", {}).get("Properties", [])
        return props[0] if props else {"name": name, "found": False}

    @mcp.tool()
    def res_chembl_search_molecule(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem phan tu thuoc/hoat chat sinh hoc tren ChEMBL."""
        r = requests.get("https://www.ebi.ac.uk/chembl/api/data/molecule/search.json", params={"q": query, "limit": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"chembl_id": m.get("molecule_chembl_id"), "pref_name": m.get("pref_name"), "max_phase": m.get("max_phase")} for m in r.json().get("molecules", [])]

    @mcp.tool()
    def res_uniprot_search_protein(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem protein va ma accession tren UniProtKB."""
        r = requests.get("https://rest.uniprot.org/uniprotkb/search", params={"query": query, "format": "json", "size": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [
            {
                "accession": x.get("primaryAccession", ""),
                "id": x.get("uniProtkbId", ""),
                "organism": x.get("organism", {}).get("scientificName", ""),
                "length": x.get("sequence", {}).get("length"),
            }
            for x in r.json().get("results", [])
        ]

    @mcp.tool()
    def res_pdb_search_structures(query: str, limit: int = 8) -> list[str]:
        """Tim kiem ma cau truc 3D protein tren RCSB PDB theo tu khoa."""
        payload = {"query": {"type": "terminal", "service": "full_text", "parameters": {"value": query}}, "return_type": "entry", "request_options": {"paginate": {"start": 0, "rows": max(1, min(limit, 20))}}}
        r = requests.post("https://search.rcsb.org/rcsbsearch/v2/query", json=payload, timeout=15)
        if r.status_code == 204:
            return []
        r.raise_for_status()
        return [x.get("identifier", "") for x in r.json().get("result_set", [])]

    @mcp.tool()
    def res_clinicaltrials_search(condition: str, limit: int = 8) -> list[dict]:
        """Tim kiem thu nghiem lam sang tren ClinicalTrials.gov theo benh ly/tinh trang."""
        r = requests.get("https://clinicaltrials.gov/api/v2/studies", params={"query.cond": condition, "pageSize": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        out = []
        for s in r.json().get("studies", []):
            ps = s.get("protocolSection", {})
            ident = ps.get("identificationModule", {})
            stat = ps.get("statusModule", {})
            out.append({"nct_id": ident.get("nctId", ""), "title": ident.get("briefTitle", ""), "status": stat.get("overallStatus", "")})
        return out

    @mcp.tool()
    def res_openfda_drug_recall(query: str, limit: int = 8) -> list[dict]:
        """Tra cuu thong bao thu hoi duoc pham (recalls) tu openFDA."""
        r = requests.get("https://api.fda.gov/drug/enforcement.json", params={"search": query, "limit": max(1, min(limit, 15))}, timeout=15)
        r.raise_for_status()
        return [{"recall_number": x.get("recall_number"), "status": x.get("status"), "reason": (x.get("reason_for_recall") or "")[:200]} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_openfda_adverse_events(drug_name: str, limit: int = 8) -> list[dict]:
        """Tra cuu cac phan ung bat loi pho bien cua mot loai thuoc tren openFDA."""
        r = requests.get(
            "https://api.fda.gov/drug/event.json",
            params={"search": f'patient.drug.medicinalproduct:"{drug_name}"', "count": "patient.reaction.reactionmeddrapt.exact", "limit": max(1, min(limit, 20))},
            timeout=15,
        )
        r.raise_for_status()
        return r.json().get("results", [])

    @mcp.tool()
    def res_nasa_apod() -> dict:
        """Lay Anh Thien Van Trong Ngay (APOD) cua NASA (dung DEMO_KEY cong khai)."""
        r = requests.get("https://api.nasa.gov/planetary/apod", params={"api_key": "DEMO_KEY"}, timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"date": d.get("date"), "title": d.get("title"), "url": d.get("url"), "explanation": (d.get("explanation") or "")[:500]}

    @mcp.tool()
    def res_iss_current_location() -> dict:
        """Xem toa do vi tri hien tai cua Tram Vu Tru Quoc Te (ISS)."""
        r = requests.get("https://api.wheretheiss.at/v1/satellites/25544", timeout=12)
        r.raise_for_status()
        d = r.json()
        return {"latitude": d.get("latitude"), "longitude": d.get("longitude"), "altitude_km": d.get("altitude"), "velocity_kmh": d.get("velocity")}

    @mcp.tool()
    def res_spacex_latest_launch() -> dict:
        """Xem thong tin vu phong ten lua SpaceX gan nhat."""
        r = requests.get("https://api.spacexdata.com/v5/launches/latest", timeout=15)
        r.raise_for_status()
        d = r.json()
        return {"name": d.get("name"), "date_utc": d.get("date_utc"), "success": d.get("success"), "details": (d.get("details") or "")[:400]}

    @mcp.tool()
    def res_usgs_recent_earthquakes(min_magnitude: float = 4.5, limit: int = 10) -> list[dict]:
        """Xem danh sach cac tran dong dat gan nhat tren toan cau tu USGS."""
        r = requests.get(
            "https://earthquake.usgs.gov/fdsnws/event/1/query",
            params={"format": "geojson", "minmagnitude": min_magnitude, "limit": max(1, min(limit, 25))},
            timeout=15,
        )
        r.raise_for_status()
        return [
            {"place": f["properties"].get("place"), "mag": f["properties"].get("mag"), "time": f["properties"].get("time"), "url": f["properties"].get("url")}
            for f in r.json().get("features", [])
        ]

    @mcp.tool()
    def res_nobel_prizes_search(year: int = 2024, category: str = "") -> list[dict]:
        """Tra cuu giai thuong Nobel theo nam va linh vuc (phy, che, med, lit, pea, eco)."""
        params: dict = {"nobelPrizeYear": year}
        if category.strip():
            params["nobelPrizeCategory"] = category.strip().lower()
        r = requests.get("https://api.nobelprize.org/2.1/nobelPrizes", params=params, timeout=15)
        r.raise_for_status()
        return [
            {
                "year": p.get("awardYear"),
                "category": p.get("category", {}).get("en"),
                "laureates": [l.get("knownName", {}).get("en") or l.get("orgName", {}).get("en") for l in p.get("laureates", [])],
            }
            for p in r.json().get("nobelPrizes", [])
        ]

    @mcp.tool()
    def res_wikidata_search_entities(query: str, lang: str = "vi", limit: int = 8) -> list[dict]:
        """Tim kiem thuc the tri thuc (QID, nhan, mo ta) tren Wikidata."""
        r = requests.get(
            "https://www.wikidata.org/w/api.php",
            params={"action": "wbsearchentities", "search": query, "language": lang, "format": "json", "limit": max(1, min(limit, 20))},
            headers=UA,
            timeout=15,
        )
        r.raise_for_status()
        return [{"id": x.get("id"), "label": x.get("label"), "description": x.get("description", ""), "url": x.get("concepturi", "")} for x in r.json().get("search", [])]

    @mcp.tool()
    def res_openmeteo_historical_weather(latitude: float, longitude: float, start_date: str, end_date: str) -> dict:
        """Tra cuu du lieu lich su thoi tiet (YYYY-MM-DD) qua Open-Meteo Archive API."""
        r = requests.get(
            "https://archive-api.open-meteo.com/v1/archive",
            params={"latitude": latitude, "longitude": longitude, "start_date": start_date, "end_date": end_date, "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum", "timezone": "auto"},
            timeout=15,
        )
        r.raise_for_status()
        return r.json().get("daily", {})

    @mcp.tool()
    def res_openmeteo_marine_forecast(latitude: float, longitude: float) -> dict:
        """Xem du bao song bien (chieu cao song) theo toa do qua Open-Meteo Marine API."""
        r = requests.get(
            "https://marine-api.open-meteo.com/v1/marine",
            params={"latitude": latitude, "longitude": longitude, "hourly": "wave_height", "forecast_days": 1},
            timeout=15,
        )
        r.raise_for_status()
        return r.json().get("hourly", {})

    @mcp.tool()
    def res_gbif_species_search(query: str, limit: int = 8) -> list[dict]:
        """Tra cuu loai sinh vat (ten khoa hoc, ho, lop, gioi) tren GBIF."""
        r = requests.get("https://api.gbif.org/v1/species/search", params={"q": query, "limit": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"scientificName": x.get("scientificName"), "kingdom": x.get("kingdom"), "family": x.get("family"), "rank": x.get("rank")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_itis_taxonomy_search(query: str, limit: int = 8) -> list[dict]:
        """Tra cuu phan loai hoc sinh vat tren ITIS (Integrated Taxonomic Information System)."""
        r = requests.get("https://www.itis.gov/ITISWebService/jsonservice/searchByScientificName", params={"srchKey": query}, timeout=15)
        r.raise_for_status()
        items = r.json().get("scientificNames") or []
        return [{"tsn": x.get("tsn"), "combinedName": x.get("combinedName"), "author": x.get("author")} for x in items[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_orcid_researcher_lookup(orcid_id: str) -> dict:
        """Tra cuu ho so nha khoa hoc cong khai theo ma ORCID."""
        r = requests.get(f"https://pub.orcid.org/v3.0/{orcid_id.strip()}/person", headers={"Accept": "application/json"}, timeout=15)
        r.raise_for_status()
        d = r.json()
        name = d.get("name", {})
        return {
            "orcid": orcid_id,
            "given_name": (name.get("given-names") or {}).get("value", ""),
            "family_name": (name.get("family-name") or {}).get("value", ""),
            "biography": (d.get("biography") or {}).get("content", ""),
        }

    @mcp.tool()
    def res_ror_institution_search(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem truong dai hoc / vien nghien cuu tren Research Organization Registry (ROR)."""
        r = requests.get("https://api.ror.org/organizations", params={"query": query}, timeout=15)
        r.raise_for_status()
        return [{"id": x.get("id"), "name": x.get("name"), "country": x.get("country", {}).get("country_name")} for x in r.json().get("items", [])[: max(1, min(limit, 20))]]

    @mcp.tool()
    def res_doaj_search_journals(query: str, limit: int = 8) -> list[dict]:
        """Tim kiem tap chi khoa hoc open-access tren DOAJ."""
        r = requests.get(f"https://doaj.org/api/search/journals/{quote_plus(query)}", params={"pageSize": max(1, min(limit, 20))}, timeout=15)
        r.raise_for_status()
        return [{"title": x.get("bibjson", {}).get("title"), "publisher": x.get("bibjson", {}).get("publisher", {}).get("name"), "pissn": x.get("bibjson", {}).get("pissn")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_datacite_doi_lookup(doi: str) -> dict:
        """Tra cuu metadata bo du lieu / bai bao tu DOI qua DataCite API."""
        r = requests.get(f"https://api.datacite.org/dois/{quote_plus(doi.strip())}", timeout=15)
        r.raise_for_status()
        attr = r.json().get("data", {}).get("attributes", {})
        titles = attr.get("titles", [])
        return {"doi": attr.get("doi"), "title": titles[0].get("title") if titles else "", "publisher": attr.get("publisher"), "publicationYear": attr.get("publicationYear")}

    @mcp.tool()
    def res_arxiv_by_category(category: str = "cs.AI", max_results: int = 8) -> list[dict]:
        """Lay cac bai bao moi nhat tren arXiv theo linh vuc (VD: cs.AI, cs.CL, cs.CR, stat.ML)."""
        r = requests.get(
            "http://export.arxiv.org/api/query",
            params={"search_query": f"cat:{category.strip()}", "sortBy": "submittedDate", "sortOrder": "descending", "max_results": max(1, min(max_results, 20))},
            headers=UA,
            timeout=20,
        )
        r.raise_for_status()
        root = ET.fromstring(r.text)
        ns = {"a": "http://www.w3.org/2005/Atom"}
        return [{"title": (e.findtext("a:title", "", ns) or "").strip().replace("\n", " "), "published": (e.findtext("a:published", "", ns) or "")[:10], "url": (e.findtext("a:id", "", ns) or "").strip()} for e in root.findall("a:entry", ns)]

    @mcp.tool()
    def res_openalex_institution_search(name: str, limit: int = 8) -> list[dict]:
        """Tim kiem co so nghien cuu / dai hoc tren OpenAlex kem so luong cong bo."""
        r = requests.get("https://api.openalex.org/institutions", params={"search": name, "per-page": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"name": x.get("display_name"), "country": x.get("country_code"), "works_count": x.get("works_count"), "cited_by_count": x.get("cited_by_count")} for x in r.json().get("results", [])]

    @mcp.tool()
    def res_openalex_top_cited_topic(query: str, limit: int = 8) -> list[dict]:
        """Tim top bai bao duoc trich dan nhieu nhat cho mot chu de tren OpenAlex."""
        r = requests.get("https://api.openalex.org/works", params={"search": query, "sort": "cited_by_count:desc", "per-page": max(1, min(limit, 15))}, headers=UA, timeout=15)
        r.raise_for_status()
        return [{"title": w.get("title"), "year": w.get("publication_year"), "cited_by_count": w.get("cited_by_count"), "doi": w.get("doi")} for w in r.json().get("results", [])]

    @mcp.tool()
    def res_pubmed_abstract_fetch(pmid: str) -> dict:
        """Lay toan bo tom tat (abstract) cua mot bai bao PubMed theo ma PMID."""
        r = requests.get("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi", params={"db": "pubmed", "id": pmid.strip(), "retmode": "xml"}, timeout=15)
        r.raise_for_status()
        root = ET.fromstring(r.text)
        title = "".join(root.find(".//ArticleTitle").itertext()) if root.find(".//ArticleTitle") is not None else ""
        abstract = "\n".join("".join(el.itertext()) for el in root.findall(".//AbstractText"))
        return {"pmid": pmid, "title": title, "abstract": abstract[:6000]}
