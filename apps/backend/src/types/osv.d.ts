export interface OsvRangeEvent {
	introduced?: string;
	fixed?: string;
	last_affected?: string;
	limit?: string;
}

export interface OsvAffected {
	package?: { name: string; ecosystem: string };
	ranges?: { type: string; events: OsvRangeEvent[] }[];
}

export interface OsvVulnerability {
	id: string;
	aliases?: string[];
	summary?: string;
	database_specific?: { severity?: string };
	affected?: OsvAffected[];
}

export interface OsvBatchResponse {
	results: { vulns?: { id: string }[] }[];
}
