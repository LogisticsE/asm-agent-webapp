# LabDataAgent Tools Reference

## Scope
This document explains every tool currently exposed to the LabDataAgent tool-calling runtime.

Source of truth:
- Tool schema: `LabDataAgent/LabDataAgent/tools_schema.py`
- Runtime registry and execution loop: `LabDataAgent/LabDataAgent/agent.py`
- Implementations: `LabDataAgent/LabDataAgent/search_functions.py`

## Runtime Behavior (How tools are executed)
- The agent runs in a tool loop in `run_agent(...)`.
- Max tool calls per request: `35` by default.
- For `AZURE_MODEL_5`, parallel tool calls are enabled (`parallel_tool_calls=True`).
- Tool registry is split into two groups:
  - `SEARCH_TOOLS`: functions that receive `top` from `top_results`.
  - `SIMPLE_TOOLS`: functions called with only schema arguments.

### Registered Tool Maps
`SEARCH_TOOLS`:
- `search_testportfolio`
- `search_sample_logistic`
- `search_turnaround_times`
- `search_containers`

`SIMPLE_TOOLS`:
- `get_database_schema`
- `find_cas_number`
- `lookup_logistics_by_testcode`
- `lookup_tat_by_testcode`
- `lookup_container_by_code`
- `lookup_testportfolio_by_code`
- `get_container_requirements_for_tests`
- `search_testportfolio_default_case`
- `get_final_answer_checkpoint`

## Data Backends Used by Tools
Configured in `search_functions.py`:
- Azure AI Search endpoint/key from env vars:
  - `AZURE_SEARCH_ENDPOINT`
  - `AZURE_SEARCH_KEY`
- Index mapping:
  - `AZURE_SEARCH_INDEX_1`: test portfolio
  - `AZURE_SEARCH_INDEX_2`: sample logistics
  - `AZURE_SEARCH_INDEX_3`: turnaround times
  - `AZURE_SEARCH_INDEX_4`: containers

Query modes used:
- Semantic query (`query_type="semantic"`) for discovery-style search tools.
- Simple query (`query_type="simple"`) for exact code lookups.

## Tool-by-Tool Reference

### 1. `search_testportfolio(search_query: str)`
Purpose:
- Master discovery tool for test/parameter rows (especially when matrix is specified).

Implementation details:
- Backend: Azure Search index 1.
- Query mode: semantic.
- Semantic config: `azuresql-test-portfolio-sc`.
- Returns selected fields only (`TEST_PORTFOLIO_SELECT_FIELDS`), including:
  - `test_code`, `test_name`, `parameter_name`, `cas_registry_number`
  - `pac_type`, matrix fields, `lod`, `loq`, `reporting_limit`, unit fields.
- Hard-coded `top=3` in implementation.

Input schema:
- `search_query` (string)

Typical use:
- Parameter + matrix lookup, or direct test code lookup before downstream tools.


### 2. `search_sample_logistic(search_query: str)`
Purpose:
- Discovery search in logistics table for sample quantity, preservation, and container requirements.

Implementation details:
- Backend: Azure Search index 2.
- Query mode: semantic.
- Semantic config: `azuresql-index-sampling-logistics`.
- Returns top N documents (default runtime `top_results`, function default is `1`).

Input schema:
- `search_query` (string)

Typical use:
- Container and sample requirement questions when exact code lookup is not yet used.


### 3. `search_turnaround_times(search_query: str)`
Purpose:
- Discovery search for standard/rush turnaround information and performer metadata.

Implementation details:
- Backend: Azure Search index 3.
- Query mode: semantic.
- Semantic config: `azuresql-index-turn-around`.

Input schema:
- `search_query` (string)

Typical use:
- General TAT questions before exact test-code filtering.


### 4. `search_containers(search_query: str)`
Purpose:
- Discovery search for container/TSC catalog and ordering attributes.

Implementation details:
- Backend: Azure Search index 4.
- Query mode: semantic.
- Semantic config: `azuresql-index-container`.

Input schema:
- `search_query` (string)

Typical use:
- Container procurement/configuration questions (barcode, per-box quantity, individual ordering).


### 5. `get_database_schema()`
Purpose:
- Returns a full 4-table schema overview with linking logic and one sample record per table.

Implementation details:
- Calls all four indexes with wildcard search (`search_text="*", top=1`).
- Returns structured object:
  - `overview`
  - `table_relationships`
  - `tables` with per-table key fields, notes, sample record.

Input schema:
- No parameters.

Typical use:
- First-call orientation and recovery when search results are ambiguous.


### 6. `lookup_logistics_by_testcode(test_code: str)`
Purpose:
- Exact-match logistics lookup by test code (CI code).

Implementation details:
- Backend: Azure Search index 2.
- Query mode: simple.
- Search fields restricted to `ci_code`.
- Returns all matching matrix variants up to `top`.

Input schema:
- `test_code` (string)

Typical use:
- After obtaining a test code from portfolio search; preferred over semantic logistics search for precision.


### 7. `lookup_tat_by_testcode(test_code: str)`
Purpose:
- Exact-match TAT lookup by test code.

Implementation details:
- Backend: Azure Search index 3.
- Query mode: simple.
- Search fields restricted to `test_code`.

Input schema:
- `test_code` (string)

Typical use:
- Precise turnaround retrieval without semantic drift.


### 8. `lookup_container_by_code(container_code: str)`
Purpose:
- Exact container lookup using TSC code or barcode prefix.

Implementation details:
- Backend: Azure Search index 4.
- Query mode: simple.
- Search fields: `tsc_code`, `tsc_main_barcode_prefix`.

Input schema:
- `container_code` (string)

Typical use:
- Converting logistics container code into customer-facing barcode and ordering metadata.


### 9. `search_testportfolio_default_case(parameter_name: str)`
Purpose:
- Parameter lookup when user did not provide matrix; constrained to default matrix context.

Implementation details:
- Backend: Azure Search index 1.
- Query mode: semantic.
- Filter: `pac_type eq 'Default Case'`.
- Uses same selected field set as `search_testportfolio`.

Input schema:
- `parameter_name` (string)

Typical use:
- No-matrix user questions (default/fallback matrix behavior).


### 10. `lookup_testportfolio_by_code(code: str, code_type: str)`
Purpose:
- Exact portfolio lookup by either test code or CAS number.

Implementation details:
- Backend: Azure Search index 1.
- Query mode: simple.
- Field selection by `code_type`:
  - `test_code` -> search field `test_code`
  - `cas_number` -> search field `cas_registry_number`

Input schema:
- `code` (string)
- `code_type` (enum: `test_code`, `cas_number`)

Typical use:
- Deterministic retry path when semantic results mismatch requested parameter.


### 11. `find_cas_number(parameter_name: str)`
Purpose:
- Resolve CAS number for a chemical name using an LLM.

Implementation details:
- Uses `generate_text(...)` with `AZURE_MODEL_4` (not Azure Search).
- Returns structured dict:
  - `parameter_name`
  - `cas_number`
  - `status` (`found`, `not_found`, `error`)

Input schema:
- `parameter_name` (string)

Typical use:
- Disambiguation step when returned parameter does not match user intent.


### 12. `get_container_requirements_for_tests(test_codes: list, matrix: str | None)`
Purpose:
- Multi-test bottle sharing and count optimization.

Implementation details:
- For each test code, pulls logistics via `lookup_logistics_by_testcode`.
- Builds normalized payload (AMT code, container, sharing rule, MRV, matrix).
- Calls `generate_text(...)` with `AZURE_MODEL_4` to compute sharing plan.
- Tries to parse JSON response; returns structured result or raw analysis fallback.

Input schema:
- `test_codes` (array of strings, required)
- `matrix` (string, optional)

Typical use:
- Questions like "How many bottles for X, Y, Z?" and "Can tests share containers?"


### 13. `get_final_answer_checkpoint()`
Purpose:
- Final validation checkpoint instructions before answering user.

Implementation details:
- Returns fixed validation checklist dict (no backend call).
- Includes action guidance for aligned, mismatched, or incomplete data.

Input schema:
- No parameters.

Typical use:
- End of technical tool sequence before composing final customer answer.

## Recommended Tool Sequences

### Sequence A: Parameter with matrix
1. `search_testportfolio("<parameter> <matrix>")`
2. `lookup_logistics_by_testcode("<test_code>")`
3. `lookup_tat_by_testcode("<test_code>")`
4. `lookup_container_by_code("<container_code>")` (if container details needed)
5. `get_final_answer_checkpoint()`

### Sequence B: Parameter without matrix
1. `search_testportfolio_default_case("<parameter>")`
2. Exact lookups by resulting `test_code`.
3. `get_final_answer_checkpoint()`

### Sequence C: Suspected parameter mismatch
1. `search_testportfolio(...)`
2. If mismatch: `find_cas_number("<parameter>")`
3. `lookup_testportfolio_by_code("<cas>", "cas_number")`
4. Continue with lookup tools.

### Sequence D: Multi-parameter bottle count
1. Resolve each parameter to test code (`search_testportfolio` or default-case variant).
2. `get_container_requirements_for_tests(["T1", "T2", ...], "<matrix optional>")`
3. `get_final_answer_checkpoint()`

## Error Behavior and Return Patterns
- Most Azure Search tools return:
  - success: list of result documents
  - failure: string like `"Not able to fetch the data at the moment"`
- Some tools return structured errors:
  - `search_testportfolio_default_case`: dict with `error` and `details`
  - `get_container_requirements_for_tests`: dict with `status: error`
  - `find_cas_number`: dict with `status: error` and `error`

## Notes for Developers
- The schema in `tools_schema.py` is verbose and policy-heavy; runtime behavior is determined by the actual function implementations in `search_functions.py`.
- For precision-sensitive flows, prefer `lookup_*` tools over semantic tools once exact codes are known.
- `search_testportfolio` and `search_testportfolio_default_case` currently use `top=3` internally regardless of caller `top` input.
