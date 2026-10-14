/**
 * The project: the user's working folder.
 *
 * <p>It groups everything about one area —its flights, its reports and its
 * layers— and it is the only unit that is named and chosen. The flight exists
 * below it but is deduced from the PDF itself, so the user never types it.
 *
 * <p>Texts that come from the server (notes, warnings, summaries) are already
 * written in the language of the interface: the request carries `Accept-Language`.
 */
import { Extent, ProductType, Representation } from '../../../catalog/domain/model/raster-layer.entity';

export interface Project {
  readonly id: number;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: string | null;
  readonly flights: number;
  readonly withReport: number;
  readonly layers: number;
}

export interface CreateProject {
  readonly name: string;
  readonly description?: string;
}

/** Result of uploading the report, the layer, or both at once. */
export interface ProjectUpload {
  readonly flightId: number | null;
  readonly flightCode: string | null;
  readonly flightCreated: boolean;
  readonly report: {
    readonly reportId: string;
    readonly status: string;
    readonly sizeBytes: number;
    readonly images: number | null;
    readonly archivedPreviousFile: string | null;
  } | null;
  readonly layer: {
    readonly slug: string;
    readonly title: string | null;
    readonly warnings: readonly string[];
  } | null;
  readonly notes: readonly string[];
}

/** What the deletion of a project took away. */
export interface ProjectDeletion {
  readonly deleted: boolean;
  readonly withdrawnLayers: number;
  readonly flights: number;
  readonly reports: number;
  readonly deletedPdfs: number;
  readonly fragments: number;
  readonly chatMessages: number;
  readonly message: string;
}

/**
 * A layer of the project, ready to be mounted on the map.
 *
 * <p>Same shape as the catalog `LayerSummary` on purpose: the viewer mounts them
 * with the same code and without a conditional branch telling them apart.
 */
export interface ProjectLayer {
  readonly slug: string;
  readonly title: string;
  readonly wmsLayer: string;
  readonly nativeSrid: number;
  readonly extent: Extent;
  readonly gsdCm: number | null;
  readonly capturedOn: string | null;
  /** Flight it belongs to. It tells which campaign it is from. */
  readonly flightId: number | null;
  readonly flightCode: string | null;

  /** What the layer represents; it decides its icon and its legend. */
  readonly productType: ProductType;
  readonly productLabel: string;
  /** How it is painted: as is or with the index ramp. */
  readonly representation: Representation;
  readonly bands: number;
  readonly dataType: string;
}

export type ChatStateCode = 'AVAILABLE' | 'PROCESSING' | 'NO_REPORT' | 'ERROR' | 'UNAVAILABLE';

export interface ChatState {
  readonly state: ChatStateCode;
  readonly available: boolean;
  readonly message: string;
}

/**
 * Card of the project: where it is, what it has and whether there is a chat.
 *
 * <p>It replaces the chat when the project only has images: it is read without
 * asking anything, and it says explicitly what is missing to have a chat.
 */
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
  readonly areaHa: number | null;
  readonly layers: number;
  readonly layersByType: readonly {
    readonly type: ProductType;
    readonly label: string;
    readonly count: number;
  }[];
  readonly resolutionCm: number | null;
  readonly flights: number;
  readonly readyReports: number;
  readonly processingReports: number;
  readonly failedReports: number;
  readonly chat: ChatState;
  readonly text: string;
}

/** The same summary in prose, written by the local model if it passes the verification. */
export interface ProjectNarrative {
  readonly text: string;
  /** `MODEL` or `SYSTEM`. */
  readonly author: string;
  readonly verified: boolean;
  readonly reason: string | null;
}

/** A figure of the report, as read from the PDF. */
export interface ReportFact {
  readonly key: string;
  readonly label: string;
  readonly value: string | null;
  readonly unit: string | null;
  /** `false`: the value came corrupted in the PDF and is NOT rebuilt. */
  readonly readable: boolean;
  readonly rawText: string | null;
}

/**
 * Preview of a PDF report NOT confirmed yet.
 *
 * <p>The server keeps it in a waiting area and reads it completely, but
 * registers nothing: no flight, no data, no index. Only when confirmed does it
 * become the report of the flight and, once processed, the chat is enabled.
 */
export interface ReportPreview {
  readonly token: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly pages: number;
  readonly template: string | null;
  readonly generatedAt: string | null;
  readonly flight: {
    readonly code: string;
    readonly zone: string | null;
    readonly version: string | null;
    readonly capturedOn: string | null;
    readonly sourceFolder: string | null;
    /** The flight already exists in the project. */
    readonly exists: boolean;
    readonly flightId: number | null;
    /** It already has a report: confirming replaces it (the previous one is archived). */
    readonly hasReport: boolean;
  };
  readonly images: {
    readonly total: number;
    readonly ok: number;
    readonly failed: number;
    readonly pending: number;
  };
  readonly facts: readonly ReportFact[];
  readonly assets: Record<string, string>;
  readonly warnings: readonly { readonly code: string; readonly message: string }[];
  /** What will happen when confirming (new flight, replaced report…). */
  readonly notes: readonly string[];
}
