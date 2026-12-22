/** The project: the user's working folder. */
import { Extent } from '../../../catalog/domain/model/raster-layer.entity';

/** DRAFT: seen only by its owner and the administrator, while it is prepared. */
export type ProjectStatus = 'DRAFT' | 'PUBLISHED';

export interface Project {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: string | null;
  readonly status: ProjectStatus;
  readonly publishedAt: string | null;
  /** Who publishes it: the owner's name is public, their email is not. */
  readonly ownerName: string | null;
  /** The server's answer to «can the current user change it?»: the owner and the administrator. */
  readonly canEdit: boolean;
  readonly flights: number;
  readonly withReport: number;
  /** Its KML layer: 0 or 1. */
  readonly vectorLayers: number;
}

export interface CreateProject {
  readonly name: string;
  readonly description?: string;
}

/** Name and description of an existing project; its URL identifier stays. */
export interface UpdateProject extends CreateProject {
  readonly id: number;
}

/** Result of uploading the report, the KML layer, or both at once. */
export interface ProjectUpload {
  readonly flightId: number | null;
  readonly flightCode: string | null;
  readonly report: {
    readonly reportId: string;
    readonly sizeBytes: number;
    readonly images: number;
  } | null;
  readonly layer: {
    readonly slug: string;
    readonly title: string | null;
    /** How many features the KML brought. */
    readonly features: number;
    readonly warnings: readonly string[];
  } | null;
  readonly notes: readonly string[];
}

/** What the deletion of a project took away. */
export interface ProjectDeletion {
  readonly deleted: boolean;
  readonly vectorLayers: number;
  readonly flights: number;
  readonly reports: number;
  readonly fragments: number;
  readonly chatMessages: number;
  readonly message: string;
}

/** A vector layer of the project (KML): points, lines and polygons. */
export interface VectorLayer {
  readonly slug: string;
  readonly title: string;
  readonly kind: 'VECTOR';
  readonly featureCount: number;
  readonly pointCount: number;
  readonly lineCount: number;
  readonly polygonCount: number;
  readonly extent: Extent;
  readonly createdAt: string;
  readonly featuresUrl: string;
}

/** Properties of a feature of a vector layer, as the server sends them. */
export interface VectorFeatureProperties {
  readonly name: string | null;
  readonly description: string | null;
  readonly attributes: Readonly<Record<string, string>>;
}

export type ChatStateCode = 'AVAILABLE' | 'PROCESSING' | 'NO_REPORT' | 'ERROR' | 'UNAVAILABLE';

export interface ChatState {
  readonly state: ChatStateCode;
  readonly available: boolean;
  readonly message: string;
}

/** Card of the project: where it is, what it has and whether there is a chat. */
export interface ProjectSummary {
  readonly projectId: number;
  readonly name: string;
  readonly location: {
    readonly departments: readonly string[];
    readonly provinces: readonly string[];
    readonly description: string;
    readonly centerLon: number;
    readonly centerLat: number;
    /** `LAYERS` or `REPORT`: where the located area comes from. */
    readonly origin: string;
    readonly attribution: string;
  } | null;
  readonly extent: Extent | null;
  readonly layers: number;
  readonly flights: number;
  readonly chat: ChatState;
  readonly text: string;
}

/** A figure of the report. */
export interface ReportFact {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly unit: string | null;
}

/** What the server read in a report that is NOT registered yet. */
export interface ReportPreview {
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly flight: {
    readonly code: string;
    readonly zone: string | null;
    readonly version: string | null;
    readonly capturedOn: string | null;
    readonly sourceFolder: string;
  };
  readonly images: { readonly total: number; readonly ok: number; readonly failed: number };
  readonly facts: readonly ReportFact[];
  readonly warnings: readonly string[];
  readonly notes: readonly string[];
}

/** A chosen report waiting for its review: the file is sent again when it is confirmed. */
export interface PendingReport {
  readonly file: File;
  readonly preview: ReportPreview;
}
