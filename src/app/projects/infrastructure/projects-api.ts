import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ProductType } from '../../catalog/domain/model/raster-layer.entity';
import {
  CreateProject,
  Project,
  ProjectDeletion,
  ProjectLayer,
  ProjectSummary,
  ProjectUpload,
  ReportPreview,
  UpdateProject,
  VectorLayer,
} from '../domain/model/project.entity';

@Injectable({ providedIn: 'root' })
export class ProjectsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/projects`;

  getAll(): Observable<Project[]> {
    return this.http.get<Project[]>(this.base);
  }

  create(project: CreateProject, context?: HttpContext): Observable<Project> {
    return this.http.post<Project>(this.base, project, { context });
  }

  update(project: UpdateProject): Observable<Project> {
    return this.http.put<Project>(`${this.base}/${project.id}`,
                                  { name: project.name, description: project.description ?? null });
  }

  /** From now on everyone sees it, read only. */
  publish(id: number, context?: HttpContext): Observable<Project> {
    return this.http.put<Project>(`${this.base}/${id}/publication`, {}, { context });
  }

  /** Back to draft: only its owner and the administrator see it. */
  unpublish(id: number): Observable<Project> {
    return this.http.delete<Project>(`${this.base}/${id}/publication`);
  }

  /** Layers of THIS project, from the server. */
  getLayers(projectId: number): Observable<ProjectLayer[]> {
    return this.http.get<ProjectLayer[]>(`${this.base}/${projectId}/layers`);
  }

  /** Vector layers (KML) of THIS project: points, lines and polygons. */
  getVectorLayers(projectId: number): Observable<VectorLayer[]> {
    return this.http.get<VectorLayer[]>(`${this.base}/${projectId}/vector-layers`);
  }

  /** GeoJSON of a vector layer. */
  vectorFeaturesUrl(projectId: number, slug: string): string {
    return `${this.base}/${projectId}/vector-layers/${encodeURIComponent(slug)}/features.geojson`;
  }

  /** Card of the project: location, layers, area and chat state. */
  getSummary(projectId: number): Observable<ProjectSummary> {
    return this.http.get<ProjectSummary>(`${this.base}/${projectId}/summary`);
  }

  /** Deletes the project with everything in it. */
  delete(id: number): Observable<ProjectDeletion> {
    return this.http.delete<ProjectDeletion>(`${this.base}/${id}`);
  }

  /** Uploads the report, the layer, or both at once. */
  upload(projectId: number, report: File | null, layer: File | null,
         type: ProductType = 'ORTHOMOSAIC', context?: HttpContext): Observable<ProjectUpload> {
    const body = new FormData();
    if (report) {
      body.append('report', report);
    }
    if (layer) {
      body.append('layer', layer);
      body.append('type', type);
    }
    return this.http.post<ProjectUpload>(`${this.base}/${projectId}/uploads`, body, { context });
  }

  // ── Preview of the PDF report ─────────────────────────────────────────────

  /** Uploads the PDF to the waiting area and returns what the server read in it. */
  createPreview(projectId: number, report: File, context?: HttpContext): Observable<ReportPreview> {
    const body = new FormData();
    body.append('report', report);
    return this.http.post<ReportPreview>(`${this.base}/${projectId}/reports/previews`, body, { context });
  }

  /** Page N (from 1) rendered as PNG by the server: it fits in `img-src 'self'`. */
  previewPageUrl(projectId: number, token: string, page: number): string {
    return `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}/pages/${page}`;
  }

  /** Confirms the reviewed PDF: creates the flight if needed and starts extraction and indexing. */
  confirmPreview(projectId: number, token: string, context?: HttpContext): Observable<ProjectUpload> {
    return this.http.post<ProjectUpload>(
      `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}/confirm`, {}, { context });
  }

  /** Discards the preview: the file is deleted without a trace. */
  discardPreview(projectId: number, token: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/${projectId}/reports/previews/${encodeURIComponent(token)}`);
  }
}
