import pytest
from ambigov.extractors import (
    extract_critical_elements,
    extract_dates,
    extract_legal_terms,
    extract_conditions,
    CriticalElements,
    SectionParser,
)


class TestDateExtraction:
    def test_explicit_dates(self):
        text = "Submit by January 15, 2024 or face penalties."
        dates = extract_dates(text)
        assert len(dates) >= 1
    
    def test_numeric_dates(self):
        text = "Due on 01/15/2024 or 2024-01-15."
        dates = extract_dates(text)
        assert len(dates) >= 1
    
    def test_relative_deadlines(self):
        text = "Payment due within 30 days of receipt."
        dates = extract_dates(text)
        assert any("30 days" in d for d in dates)
    
    def test_no_false_positives(self):
        text = "The quick brown fox jumped over the lazy dog."
        dates = extract_dates(text)
        assert len(dates) == 0


class TestLegalTermExtraction:
    def test_shall(self):
        terms = extract_legal_terms("The applicant shall submit the form.")
        assert "shall" in terms
    
    def test_notwithstanding(self):
        terms = extract_legal_terms("Notwithstanding the above, payment is due.")
        assert "notwithstanding" in terms
    
    def test_multiple_terms(self):
        text = "The party shall, pursuant to section 5, hereby agree."
        terms = extract_legal_terms(text)
        assert "shall" in terms
        assert "pursuant to" in terms
        assert "hereby" in terms


class TestConditionExtraction:
    def test_if_clause(self):
        conds = extract_conditions("If the payment is late, penalties apply.")
        assert any("if" in c for c in conds)
    
    def test_unless_clause(self):
        conds = extract_conditions("You must pay unless an extension is granted.")
        assert any("unless" in c for c in conds)
    
    def test_provided_that(self):
        conds = extract_conditions("Access granted, provided that fees are paid.")
        assert any("provided that" in c for c in conds)


class TestCriticalElements:
    def test_subtraction(self):
        source = CriticalElements(
            dates={"jan 15", "feb 1"},
            legal_terms={"shall", "must"},
            conditions={"if", "unless"},
        )
        output = CriticalElements(
            dates={"jan 15"},
            legal_terms={"shall"},
            conditions={"if"},
        )
        missing = source - output
        
        assert "feb 1" in missing.dates
        assert "must" in missing.legal_terms
        assert "unless" in missing.conditions
    
    def test_len(self):
        elements = CriticalElements(
            dates={"a", "b"},
            legal_terms={"c"},
            conditions={"d", "e", "f"},
        )
        assert len(elements) == 6


class TestSectionParser:
    def test_classify_deadline_section(self):
        parser = SectionParser()
        text = "Payment is due by the 15th of each month."
        assert parser.classify_section(text) == "deadlines"
    
    def test_classify_obligation_section(self):
        parser = SectionParser()
        text = "The applicant shall provide all required documents."
        assert parser.classify_section(text) == "obligations"
