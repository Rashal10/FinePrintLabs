import pytest
import torch

from ambigov.losses import OmissionPenaltyLoss, SectionAwareLoss, LossConstrainedLoss


class TestOmissionPenaltyLoss:
    def test_no_omission(self):
        loss_fn = OmissionPenaltyLoss()
        source = "Submit by January 15, 2024."
        output = "Submit by January 15, 2024."
        loss = loss_fn(source, output)
        assert loss.item() == 0.0
    
    def test_missing_date(self):
        loss_fn = OmissionPenaltyLoss()
        source = "Submit by January 15, 2024."
        output = "Submit the form on time."
        loss = loss_fn(source, output)
        assert loss.item() > 0
    
    def test_missing_legal_term(self):
        loss_fn = OmissionPenaltyLoss()
        source = "The applicant shall submit the form."
        output = "The applicant submits the form."
        loss = loss_fn(source, output)
        assert loss.item() > 0


class TestSectionAwareLoss:
    def test_deadline_section_weight(self):
        loss_fn = SectionAwareLoss()
        base_loss = torch.tensor(1.0)
        deadline_loss = loss_fn(base_loss, "deadlines")
        general_loss = loss_fn(base_loss, "general")
        assert deadline_loss.item() > general_loss.item()
    
    def test_unknown_section(self):
        loss_fn = SectionAwareLoss()
        base_loss = torch.tensor(1.0)
        loss = loss_fn(base_loss, "unknown_section")
        assert loss.item() == 1.0


class TestLossConstrainedLoss:
    def test_combined_loss(self):
        loss_fn = LossConstrainedLoss()
        lm_loss = torch.tensor(2.0)
        source = "Submit by January 15, 2024."
        output = "Submit your form."
        result = loss_fn(lm_loss, source, output, section_type="deadlines")
        
        assert "total" in result
        assert "lm_loss" in result
        assert "omission_loss" in result
        assert result["total"].item() > result["lm_loss"].item()
