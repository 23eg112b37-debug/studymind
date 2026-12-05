"""Run this FIRST:  python test_llm.py
Tells you instantly whether your key + model work, without starting the website."""
from agents.llm import call_llm, MODEL
print("Using model:", MODEL)
print("Reply:", call_llm("Say hello in 5 words."))
