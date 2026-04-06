// Secure AI Gateway Dashboard Logic
const liveFeed = document.getElementById('live-feed');

const MOCK_LEAKS = [
    { model: 'GPT-4o', user: 'emp_29', type: 'PERSON', raw: 'Meeting with John Smith today', redacted: 'Meeting with [USER] today' },
    { model: 'Claude 3.5', user: 'mgr_04', type: 'EMAIL', raw: 'Send to alice.wond@corp.com', redacted: 'Send to [EMAIL]' },
    { model: 'Gemini 1.5', user: 'emp_12', type: 'CODENAME', raw: 'Project Starlight proposal', redacted: 'Project [SECRET] proposal' },
    { model: 'GPT-4o', user: 'emp_03', type: 'PHONE', raw: 'Call me at 555-0199', redacted: 'Call me at [PHONE]' },
    { model: 'DeepSeek', user: 'dev_01', type: 'KEY', raw: 'API Key: sk-4k2l...', redacted: 'API Key: [REDACTED]' }
];

function addFeedItem() {
    const data = MOCK_LEAKS[Math.floor(Math.random() * MOCK_LEAKS.length)];
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const item = document.createElement('div');
    item.className = 'feed-item';
    item.innerHTML = `
        <div class="meta">
            <span>${time} • User: ${data.user}</span>
            <span>Model: ${data.model}</span>
        </div>
        <div class="content">
            <span class="leak-detected">[INBOUND LEAK PREVENTION]</span>
            <p style="opacity: 0.6; font-size: 0.75rem; margin-top: 4px;">Original: "${data.raw}"</p>
            <div class="redacted-box">
                >> PROXY OUTPUT: "${data.redacted}"
            </div>
        </div>
    `;

    // Add to top and remove old ones
    liveFeed.insertBefore(item, liveFeed.firstChild);
    if (liveFeed.children.length > 10) {
        liveFeed.removeChild(liveFeed.lastChild);
    }
}

// Sidebar Navigation
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
        document.querySelector('.nav-item.active').classList.remove('active');
        item.classList.add('active');
        
        const view = item.getAttribute('data-view');
        document.getElementById('view-title').innerText = item.innerText.trim();
        document.getElementById('view-desc').innerText = `Management console for ${view} operations.`;
    });
});

// Initialize with some items
for (let i = 0; i < 3; i++) {
    setTimeout(addFeedItem, i * 800);
}

// Start live simulation
setInterval(addFeedItem, 4000);

// Randomly update stats
setInterval(() => {
    const stats = document.querySelectorAll('.stat-value:not(.grade)');
    stats.forEach(stat => {
        if (Math.random() > 0.7) {
            let val = parseInt(stat.innerText.replace(',', ''));
            val += Math.floor(Math.random() * 5);
            stat.innerText = val.toLocaleString();
        }
    });
}, 5000);
