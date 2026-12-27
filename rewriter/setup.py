from setuptools import setup, find_packages

setup(
    name="factlocker-rewriter",
    version="0.2.0",
    packages=find_packages(where="src"),
    package_dir={"": "src"},
    python_requires=">=3.9",
    # factlocker lives in ../factlocker and is installed by requirements.txt.
    install_requires=[
        "torch>=2.0.0,<3",
        "transformers>=4.30.0,<6",
        "sentencepiece>=0.1.99",
        "pyyaml>=6.0,<7",
        "tqdm>=4.65.0,<5",
        "textstat>=0.7.3,<0.8",
    ],
)
