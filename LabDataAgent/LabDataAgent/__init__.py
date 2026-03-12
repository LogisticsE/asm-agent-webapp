"""
LabDataAgent - Tool-Calling Lab Data Search Agent

This module contains the LabDataAgent with tool-calling capability.
LabDataAgent searches 4 database tables for technical data about lab tests.
"""

from .agent import (
    run_agent,
    SYSTEM_PROMPT,
    get_client,
    AZURE_MODEL_4,
    AZURE_MODEL_5,
    SEARCH_TOOLS,
    SIMPLE_TOOLS
)
from .model_clients import MODEL_A_NAME, MODEL_B_NAME, get_available_models
from .usage_tracker import get_usage_tracker
from .search_functions import (
    search_testportfolio,
    search_sample_logistic,
    search_turnaround_times,
    search_containers,
    get_database_schema,
    find_cas_number,
    lookup_logistics_by_testcode,
    lookup_tat_by_testcode,
    lookup_container_by_code,
    lookup_testportfolio_by_code,
    search_testportfolio_default_case,
    get_container_requirements_for_tests
)
from .tools_schema import TOOLS

__all__ = [
    'run_agent',
    'SYSTEM_PROMPT',
    'get_client',
    'AZURE_MODEL_4',
    'AZURE_MODEL_5',
    'MODEL_A_NAME',
    'MODEL_B_NAME',
    'get_available_models',
    'get_usage_tracker',
    'TOOLS',
    'SEARCH_TOOLS',
    'SIMPLE_TOOLS',
    'search_testportfolio',
    'search_sample_logistic',
    'search_turnaround_times',
    'search_containers',
    'get_database_schema',
    'find_cas_number',
    'lookup_logistics_by_testcode',
    'lookup_tat_by_testcode',
    'lookup_container_by_code',
    'lookup_testportfolio_by_code',
    'search_testportfolio_default_case',
    'get_container_requirements_for_tests'
]
