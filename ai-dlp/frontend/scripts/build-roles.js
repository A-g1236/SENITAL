const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROLE = process.env.APP_ROLE; // 'admin' or 'employee'
if (!ROLE) {
    console.error("❌ APP_ROLE environment variable must be set (admin|employee)");
    process.exit(1);
}

const APP_DIR = path.join(__dirname, '..', 'src', 'app');
const DELETED_PATHS = {
    admin: ['chat'],
    employee: ['admin']
};

console.log(`🚀 Preparing build for role: ${ROLE}`);

// 1. Restore everything first (in case of previous aborted build)
const restore = (role) => {
    const paths = DELETED_PATHS[role === 'admin' ? 'employee' : 'admin'];
    paths.forEach(p => {
        const hiddenPath = path.join(APP_DIR, `_${p}`);
        const normalPath = path.join(APP_DIR, p);
        if (fs.existsSync(hiddenPath)) {
            console.log(`  Restoring ${p}...`);
            fs.renameSync(hiddenPath, normalPath);
        }
    });
};

// Restore from potential previous runs
restore('admin');
restore('employee');

// 2. Hide excluded routes
const exclude = (role) => {
    const paths = DELETED_PATHS[role];
    paths.forEach(p => {
        const normalPath = path.join(APP_DIR, p);
        const hiddenPath = path.join(APP_DIR, `_${p}`);
        if (fs.existsSync(normalPath)) {
            console.log(`  Excluding ${p} (renaming to _${p})...`);
            fs.renameSync(normalPath, hiddenPath);
        }
    });
};

exclude(ROLE);

try {
    // 2. Hide common forbidden folders (like API routes which fail in static export)
    const forbidden = ['api'];
    forbidden.forEach(folder => {
        const folderPath = path.join(APP_DIR, folder);
        if (fs.existsSync(folderPath)) {
            console.log(`  Excluding ${folder} (renaming to _${folder})...`);
            fs.renameSync(folderPath, path.join(APP_DIR, `_${folder}`));
        }
    });

    console.log(`🏗️ Running Next.js build for ${ROLE}...`);
    execSync('npm run build', { stdio: 'inherit' });
    console.log(`✅ Build completed for ${ROLE}`);
} catch (err) {
    console.error(`❌ Build failed: ${err.message}`);
} finally {
    console.log(`🧹 Restoring project structure...`);
    restore(ROLE);
}
