const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const REPLACEMENTS = [
  { old: 'CoreLoop', new: 'Heart' },
  { old: 'runCoreLoop', new: 'heart.beat' }, // Special case
  { old: 'coreLoop', new: 'heart' },
  
  { old: 'Planner', new: 'Cortex' },
  { old: 'planner', new: 'cortex' },
  { old: 'src/planner', new: 'src/cortex' }, // Directory
  
  { old: 'Sandbox', new: 'Lab' },
  { old: 'sandbox', new: 'lab' },
  
  { old: 'BudgetManager', new: 'Treasury' },
  { old: 'budgetManager', new: 'treasury' },
  
  { old: 'PolicyEngine', new: 'Governor' },
  { old: 'policyEngine', new: 'governor' },
  
  { old: 'EventBus', new: 'NervousSystem' },
  { old: 'eventBus', new: 'nervousSystem' },
  
  { old: 'Identity', new: 'Genome' },
  { old: 'identity', new: 'genome' },
  
  { old: 'Wallet', new: 'Vault' },
  { old: 'wallet', new: 'vault' },
  { old: 'wallet.json', new: 'vault.json' },
  
  { old: 'Metrics', new: 'Vitals' },
  { old: 'metrics', new: 'vitals' },
  
  { old: 'RecoveryManager', new: 'Healer' },
  { old: 'recoveryManager', new: 'healer' },
  
  { old: 'nemoclaw', new: 'autark' },
  { old: 'Nemoclaw', new: 'Autark' },
  { old: 'NEMOCLAW', new: 'AUTARK' },
  { old: '.automaton', new: '.autark' }
];

const FILE_RENAMES = [
  { old: 'src/kernel/CoreLoop.ts', new: 'src/kernel/Heart.ts' },
  { old: 'src/planner', new: 'src/cortex' },
  { old: 'src/execution/Sandbox.ts', new: 'src/execution/Lab.ts' },
  { old: 'src/economy/BudgetManager.ts', new: 'src/economy/Treasury.ts' },
  { old: 'src/governance/PolicyEngine.ts', new: 'src/governance/Governor.ts' },
  { old: 'src/nervous/EventBus.ts', new: 'src/nervous/NervousSystem.ts' },
  { old: 'src/identity/Identity.ts', new: 'src/identity/Genome.ts' },
  { old: 'src/identity/wallet.ts', new: 'src/identity/Vault.ts' },
  { old: 'src/utils/metrics.ts', new: 'src/utils/Vitals.ts' }
];

// 1. Rename Files and Directories using git mv
for (const rename of FILE_RENAMES) {
  try {
    if (fs.existsSync(rename.old)) {
      console.log(`git mv ${rename.old} ${rename.new}`);
      execSync(`git mv ${rename.old} ${rename.new}`, { stdio: 'inherit' });
    }
  } catch (e) {
    console.error(`Failed to move ${rename.old} to ${rename.new}`, e.message);
  }
}

// 2. String Replacements
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      if (!file.includes('node_modules') && !file.includes('.git') && !file.includes('dist') && !file.includes('legacy_extracts')) {
        results = results.concat(walk(file));
      }
    } else {
      // Only modify specific file types
      if (file.endsWith('.ts') || file.endsWith('.js') || file.endsWith('.json') || file.endsWith('.md') || file.endsWith('.yml') || file.endsWith('.sh') || file.endsWith('Dockerfile') || file.endsWith('.env')) {
        results.push(file);
      }
    }
  });
  return results;
}

const allFiles = walk('.');
for (const file of allFiles) {
  // Skip this script itself
  if (file.includes('rename_autark.js')) continue;

  let content = fs.readFileSync(file, 'utf8');
  let originalContent = content;
  let modified = false;

  for (const rep of REPLACEMENTS) {
    // Global replacement without regex to avoid special char issues, unless needed
    const regex = new RegExp(rep.old, 'g');
    if (regex.test(content)) {
      content = content.replace(regex, rep.new);
      modified = true;
    }
  }

  if (modified) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated content in ${file}`);
  }
}
