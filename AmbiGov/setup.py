from setuptools import setup, find_packages

setup(
    name="ambigov",
    version="0.1.0",
    packages=find_packages(where="src"),
    package_dir={"": "src"},
    python_requires=">=3.9",
    install_requires=[
        "torch>=2.0.0",
        "transformers>=4.30.0",
        "spacy>=3.5.0",
        "pyyaml>=6.0",
    ],
)
