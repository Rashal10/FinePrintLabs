"""FactLocker: did the rewrite keep the deadlines, amounts and obligations of the original?"""

from .compare import Finding, Report, check
from .facts import Fact, extract

__version__ = "0.1.0"
__all__ = ["check", "extract", "Fact", "Finding", "Report"]
