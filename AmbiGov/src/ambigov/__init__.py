"""AmbiGov - bureaucratic doc simplification without losing the important bits."""

__version__ = "0.1.0"

from .extractors import CriticalElements, extract_critical_elements
from .losses import LossConstrainedLoss
from .model import SimplificationModel
