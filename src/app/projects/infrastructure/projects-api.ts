import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ProductType } from '../../catalog/domain/model/raster-layer.entity';
import {
  CreateProject,
  Project,
  ProjectDeletion,
  ProjectLayer,
  ProjectNarrative,
  ProjectSummary,
  ProjectUpload,
  ReportPreview,
} from '../domain/model/project.entity';

@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/projects`;

  getAll(): Observable<Project[]> {
    return this.http.get<Project[]>(this.base);
  }

  create(project: CreateProject): Observable<Project> {
    return this.http.post<Project>(this.base, project);
  }

  /** Layers of THIS project, from the server. */
  getLayers(projectId: number): Observable<ProjectLayer[]> {
    return this.http.get<ProjectLayer[]>(`${this.base}/${projectId}/layers`);
  }

  /**
   * Card of the project: location, layers, area and chat state.
   *
   * <p>It comes from the database in milliseconds. The prose version is asked
   * separately because it goes through the language model and takes seconds: if
   * they were a single request, the card would take as long as the model.
   */
  getSummary(projectId: number): Observable<ProjectSummary> {
    return this.http.get<ProjectSummary>(`${this.base}/${projectId}/summary`);
  }

  /** The summary written by the local model, with its figures and places verified. */
  getNarrative(projectId: number): Observable<ProjectNarrative> {
    return this.http.get<ProjectNarrative>(`${this.base}/${projectId}/summary/narrative`);
  }

  /**
   * Deletes the project with everything in it.
   *
   * <p>It answers with a body and not 204: the user has just confirmed a deletion
   * and deserves to know what it took away —how many layers were also withdrawn
   * from GeoServer—.
   */
  delete(id: number): Observable<ProjectDeletion> {
    return this.http.delete<ProjectDeletion>(`${this.base}/${id}`);
  }

  /**
   * Uploads the report, the layer, or both at once.
   *
   * <p>No flight code is sent: it is written INSIDE the PDF and the server reads
   * it from there.
   */
  upload(projectId: number, report: File | null, layer: File | null,
         type: ProductType = 'ORTHOMOSAIC'): Observable<ProjectUpload> {
    const body = new FormData();
    if (report) {
      body.append('report', report);
    }
    if (layer) {
      body.append('layer', layer);
      // What the layer represents: the server cannot deduce it from the file —an
      // RGB GeoTIFF can be an orthomosaic or a satellite scene— and both what is
      // accepted and how it is painted depend on it.
      body.append('type', type);
    }
    return this.http.post<ProjectUpload>(`${this.base}/${projectId}/uploads`, body);
  }

  // ── Preview of the PDF report ─────────────────────────────────────────────

  /**
   * Uploads the PDF to the waiting area and returns what the server read in it.
   *
   * <p>It registers nothing: the user reviews the pages and the figures and
   * decides. A PDF without the report template is rejected here (400) and not kept.
   */
  createPreview(projectId: number, report: File): Observable<ReportPreview> {
    const body = new FormData();
    body.append('report', report);
    return this.http.post<ReportPreview>(`${this.base}/${projectId}/reports/previews`, body);
  }

  /** Page N (from 1) rendered as PNG by the server: it fits in `img-src 'self'`. */
  previewPageUrl(projectId: number, token: string, page: number): string {
    return `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}/pages/${page}`;
  }

  /** Confirms the reviewed PDF: creates the flight if needed and starts extraction and indexing. */
  confirmPreview(projectId: number, token: string): Observable<ProjectUpload> {
    return this.http.post<ProjectUpload>(
      `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}/confirm`, {});
  }

  /** Discards the preview: the file is deleted without a trace. */
  discardPreview(projectId: number, token: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}`);
  }
}
