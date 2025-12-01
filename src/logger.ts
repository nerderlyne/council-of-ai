import { writeFileSync } from "fs";
import { join } from "path";

class Logger {
    private logOutput: string = "";

    log(message: string) {
        console.log(message);
        this.logOutput += message + "\n";
    }

    reset() {
        this.logOutput = "";
    }

    saveToFile(filename?: string) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const logFilename = filename || `proposal-analysis-${timestamp}.log`;
        const logPath = join(process.cwd(), "logs", logFilename);

        try {
            // Create logs directory if it doesn't exist
            const { mkdirSync } = require("fs");
            const logsDir = join(process.cwd(), "logs");
            try {
                mkdirSync(logsDir, { recursive: true });
            } catch (e) {
                // Directory already exists
            }

            writeFileSync(logPath, this.logOutput, "utf-8");
            console.log(`\n📁 Log saved to: ${logPath}`);
        } catch (error) {
            console.error(`Failed to save log file: ${error}`);
        }
    }

    getOutput(): string {
        return this.logOutput;
    }
}

export const logger = new Logger();
