import fs from "node:fs";

// Read payload from stdin
try {
  const input = fs.readFileSync(0, "utf-8");
  if (!input.trim()) {
    console.log(JSON.stringify({ decision: "allow" }));
    process.exit(0);
  }

  const payload = JSON.parse(input);
  const toolName = payload.toolCall?.name;
  const args = payload.toolCall?.args || {};

  if (toolName === "run_command") {
    const cmd = args.CommandLine || "";
    
    // Check for dangerous patterns
    const dangerousPatterns = [
      { regex: /git\s+push\s+.*--force/i, reason: "Force pushing to remote repository is strictly forbidden." },
      { regex: /git\s+push\s+.*-f(\s|$)/i, reason: "Force pushing (-f) to remote is dangerous and forbidden." },
      { regex: /git\s+reset\s+--hard/i, reason: "Hard resetting git working tree can cause unrecoverable data loss." },
      { regex: /rm\s+-rf\s+[\/\\]/i, reason: "Deleting root or system files is blocked." },
      { regex: /format\s+[a-z]:/i, reason: "Disk formatting command blocked." }
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.regex.test(cmd)) {
        console.log(JSON.stringify({
          decision: "deny",
          reason: `[Safety Gate Intercepted]: ${pattern.reason}`
        }));
        process.exit(0);
      }
    }
  }

  // Allow all other normal commands
  console.log(JSON.stringify({ decision: "allow" }));
} catch (err) {
  // If parsing fails, fail-safe to allow
  console.log(JSON.stringify({ decision: "allow" }));
}
