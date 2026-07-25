with open("frontend/src/app/page.tsx", "r") as f:
    lines = f.readlines()

for i, line in enumerate(lines):
    if "return (" in line:
        print(f"{i}: {line}")
