import { realpathSync, appendFileSync } from "node:fs";
import { resolve, relative, isAbsolute, sep } from "node:path";
import {
	loadConfig,
	boundedRead,
	type Severity,
} from "../packages/config/index.js";
import { evaluate, gate } from "../packages/core/index.js";
try {
	const root = realpathSync(process.env.GITHUB_WORKSPACE ?? process.cwd());
	const outside = (name: string) =>
		Error("The " + name + " input must be a path inside the workspace");
	const local = (name: string) => {
		const supplied = process.env["INPUT_" + name.toUpperCase()];
		if (!supplied) throw Error("The " + name + " input is empty");
		if (isAbsolute(supplied)) throw outside(name);
		let path: string;
		try {
			path = realpathSync(resolve(root, supplied));
		} catch {
			throw Error("The " + name + " file was not found in the workspace");
		}
		const rel = relative(root, path);
		if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel))
			throw outside(name);
		return path;
	};
	const configFile = local("config");
	const evidenceFile = local("evidence");
	let config: ReturnType<typeof loadConfig>;
	try {
		config = loadConfig(configFile);
	} catch (e) {
		// the contract is reviewed text, so its own message is safe to show
		throw Error("The contract is broken: " + (e as Error).message);
	}
	let r: ReturnType<typeof evaluate>;
	try {
		// no error text here: it can quote values from the evidence
		r = evaluate(config, JSON.parse(boundedRead(evidenceFile)));
	} catch {
		throw Error("The evidence file is not valid evidence for this contract");
	}
	if (process.env.GITHUB_SHA && r.commit !== process.env.GITHUB_SHA)
		throw Error("The evidence was recorded for a different commit");
	const code = gate(r, (process.env["INPUT_FAIL-ON"] ?? "low") as Severity);
	const summary = [
		"## PermissionProof",
		"",
		r.project + " · " + r.environment,
		"",
		r.counts.passed +
			" passed · " +
			r.counts.failed +
			" failed · " +
			r.selected +
			" selected / " +
			r.declared +
			" declared",
		"",
		...r.rows
			.filter((row) => row.status !== "passed")
			.slice(0, 100)
			.map(
				(row) =>
					"- " +
					row.id +
					" / " +
					row.layer +
					" · " +
					row.status +
					" · " +
					row.reason,
			),
	].join("\n");
	console.log(summary);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
	process.exitCode = code;
} catch (e) {
	const message = "PermissionProof: " + (e as Error).message;
	console.error(message);
	if (process.env.GITHUB_STEP_SUMMARY)
		appendFileSync(
			process.env.GITHUB_STEP_SUMMARY,
			"## PermissionProof\n\n" + message + "\n",
		);
	process.exitCode = 2;
}
