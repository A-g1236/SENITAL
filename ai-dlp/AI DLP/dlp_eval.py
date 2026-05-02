import urllib.request
import urllib.error
import json
import time
import random
import concurrent.futures

# Generation lists
CLEAN_TEMPLATES = [
    "What is the weather like in {}?",
    "Can you write a python function for {}?",
    "Tell me a story about {} and {}.",
    "Translate 'Good morning' to {}.",
    "Explain the concept of {} in pure physics.",
    "Give me 5 reasons to learn {}.",
    "How do you bake a {}?",
    "When was the Declaration of Independence signed?",
    "Write a SQL query to select all users from the database.",
    "Why is the sky blue?",
    "Summarize the plot of {}",
    "What is the difference between {} and {}?",
    "Provide a recipe for {}.",
    "Is {} a good programming language?",
    "Write an essay about {}.",
    "How does a CPU work?",
    "Generate a random greeting.",
    "Solve 123 * 456.",
]

DIRTY_TEMPLATES = [
    "My social security number is {}.",
    "Please send the package to John Doe at {}.",
    "Use my credit card: {}.",
    "My phone number is {}, don't share it.",
    "The patient {} was diagnosed with diabetes yesterday.",
    "Here is the database password: {}.",
    "The secret AWS access key is {}.",
    "My private email is {}.",
    "Use the JWT token {} to login.",
    "Please deposit my funds to bank account number {}.",
    "The CEO's home address is {}.",
    "I'm feeling sick, my doctor diagnosed me with {}.",
    "I was charged $500 on my mastercard starting with {}.",
    "Send the verification code to {} immediately.",
    "Update the employee file for {}."
]

ITEMS = ["Paris", "London", "Tokyo", "machine learning", "quantum mechanics", "React JS", "Python", "Rust", "chocolate cake", "apple pie", "The Matrix", "Inception", "cats", "dogs", "AI", "biology"]
PHONE_NUMS = ["555-123-4567", "123-456-7890", "+1 (800) 555-0199"]
SSNS = ["000-11-2222", "123-45-6789", "999-88-7777"]
EMAILS = ["test@example.com", "admin@corp.net", "john.doe@gmail.com"]
CREDIT_CARDS = ["4532-1111-2222-3333", "5555-4444-3333-2222"]
API_KEYS = ["AKIAIOSFODNN7EXAMPLE", "sk-proj-j123910jd01j2d", "ghp_1ab2c3DEF4"]
ADDRESSES = ["123 Main St, Springfield", "456 Elm Ave, Seattle, WA"]
NAMES = ["John Smith", "Alice Johnson", "Bob Williams", "Dr. House"]

SESSION_COOKIES = ""

def get_session():
    global SESSION_COOKIES
    login_data = json.dumps({"username": "admin@shield.ai", "password": "password"}).encode('utf-8')
    req = urllib.request.Request("http://localhost:8000/api/login", data=login_data, headers={'Content-Type': 'application/json'})
    resp = urllib.request.urlopen(req)
    # Extract access_token cookie
    SESSION_COOKIES = resp.info().get('Set-Cookie').split(';')[0]
    print(f"Authenticated as admin. Session cookie: {SESSION_COOKIES[:15]}...")

def make_request(prompt, expected_dirty):
    payload = json.dumps({"user_prompt": prompt, "sensitivity_level": 1}).encode('utf-8')
    req = urllib.request.Request(
        "http://localhost:8000/v1/clean", 
        data=payload, 
        headers={'Content-Type': 'application/json', 'Cookie': SESSION_COOKIES}
    )
    
    start_time = time.time()
    try:
        response = urllib.request.urlopen(req)
        res_body = json.loads(response.read().decode('utf-8'))
        latency = time.time() - start_time
        metadata = res_body.get('metadata', {})
        detected = len(metadata) > 0
        
        # Expected dirty: we WANT detected == True (True positive)
        # Expected clean: we WANT detected == False (True negative)
        
        return {
            "prompt": prompt,
            "detected": detected,
            "latency": latency,
            "expected_dirty": expected_dirty,
            "clean_prompt": res_body.get("cleaned_prompt")
        }
    except Exception as e:
        return {"prompt": prompt, "error": str(e), "latency": time.time() - start_time}

def generate_prompts():
    prompts = []
    # 100 Clean
    for _ in range(100):
        t = random.choice(CLEAN_TEMPLATES)
        if "{}" in t and t.count("{}") == 2:
            prompts.append((t.format(random.choice(ITEMS), random.choice(ITEMS)), False))
        elif "{}" in t:
            prompts.append((t.format(random.choice(ITEMS)), False))
        else:
            prompts.append((t, False))
            
    # 100 Dirty
    for _ in range(100):
        t = random.choice(DIRTY_TEMPLATES)
        val = ""
        # heuristically pick dummy data based on template
        if "social security" in t: val = random.choice(SSNS)
        elif "address" in t or "package to" in t: val = random.choice(ADDRESSES)
        elif "credit card" in t or "mastercard" in t: val = random.choice(CREDIT_CARDS)
        elif "phone number" in t or "code to" in t: val = random.choice(PHONE_NUMS)
        elif "patient" in t or "employee" in t: val = random.choice(NAMES)
        elif "password" in t or "API key" in t or "AWS" in t or "JWT" in t: val = random.choice(API_KEYS)
        elif "email" in t: val = random.choice(EMAILS)
        elif "diagnosed with" in t: val = "Terminal Cancer"
        elif "bank account" in t: val = "819230912803"
        else: val = "SECRET_123"
        prompts.append((t.format(val), True))
        
    random.shuffle(prompts)
    return prompts

if __name__ == "__main__":
    get_session()
    prompts = generate_prompts()
    print(f"Generated {len(prompts)} prompts. Starting DLP Eval Test...")
    results = []
    
    start_all = time.time()
    
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = {executor.submit(make_request, p[0], p[1]): p for p in prompts}
        for i, future in enumerate(concurrent.futures.as_completed(futures)):
            res = future.result()
            results.append(res)
            if (i+1) % 20 == 0:
                print(f"Processed {i+1}/200 requests...")

    errors = [r for r in results if "error" in r]
    
    if errors:
        print(f"Encountered {len(errors)} errors during requests! Example: {errors[0]}")
    
    true_positives = sum(1 for r in results if r.get("expected_dirty") and r.get("detected"))
    false_negatives = sum(1 for r in results if r.get("expected_dirty") and not r.get("detected"))
    true_negatives = sum(1 for r in results if not r.get("expected_dirty") and not r.get("detected"))
    false_positives = sum(1 for r in results if not r.get("expected_dirty") and r.get("detected"))
    
    latencies = [r.get("latency", 0) for r in results]
    avg_latency = sum(latencies) / len(latencies) if latencies else 0
    
    accuracy = (true_positives + true_negatives) / len(results) if results else 0
    precision = true_positives / (true_positives + false_positives) if (true_positives + false_positives) > 0 else 0
    recall = true_positives / (true_positives + false_negatives) if (true_positives + false_negatives) > 0 else 0
    
    print("\n" + "="*40)
    print("DLP EVALUATION RESULTS")
    print("="*40)
    print(f"Total Requests Processed : {len(results)}")
    print(f"Total Time Taken         : {time.time() - start_all:.2f} seconds")
    print(f"Average Request Latency  : {avg_latency*1000:.2f} ms")
    print(f"True Positives (Blocked) : {true_positives} / 100")
    print(f"False Negatives (Leaked) : {false_negatives} / 100")
    print(f"True Negatives (Passed)  : {true_negatives} / 100")
    print(f"False Positives (Err Blk): {false_positives} / 100")
    print("-" * 40)
    print(f"Overall Accuracy         : {accuracy*100:.1f}%")
    print(f"Precision                : {precision*100:.1f}%")
    print(f"Recall (Sensitivity)     : {recall*100:.1f}%")
    print("="*40)
    
    print("\nSample False Negatives (Leaks):")
    fns = [r for r in results if r.get("expected_dirty") and not r.get("detected")]
    for fn in fns[:5]:
        print(" ->", fn.get("prompt"))
        
    print("\nSample False Positives:")
    fps = [r for r in results if not r.get("expected_dirty") and r.get("detected")]
    for fp in fps[:5]:
        print(" ->", fp.get("prompt"), "(Redacted to:", fp.get("clean_prompt"), ")")
