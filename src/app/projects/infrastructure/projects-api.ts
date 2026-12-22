import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CreateProject,
  Project,
  ProjectDeletion,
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

  /** Vector layers (KML) of THIS project: points, lines and polygons. */
  getVectorLayers(projectId: number): Observable<VectorLayer[]> {
    return this.http.get<VectorLayer[]>(`${this.base}/${projectId}/vector-layers`);
  }

  deleteVectorLayer(projectId: number, slug: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${projectId}/vector-layers/${encodeURIComponent(slug)}`);
  }

  /** GeoJSON of a vector layer. */
  vectorFeaturesUrl(projectId: number, slug: string): string {
    return `${this.base}/${projectId}/vector-layers/${encodeURIComponent(slug)}/features.geojson`;
  }

  /** Card of the project: location, layers and chat state. */
  getSummary(projectId: number): Observable<ProjectSummary> {
    return this.http.get<ProjectSummary>(`${this.base}/${projectId}/summary`);
  }

  /** Deletes the project with everything in it. */
  delete(id: number): Observable<ProjectDeletion> {
    return this.http.delete<ProjectDeletion>(`${this.base}/${id}`);
  }

  /** Uploads the report, the KML layer, or both at once. */
  upload(projectId: number, report: File | null, layer: File | null,
         context?: HttpContext): Observable<ProjectUpload> {
    const body = new FormData();
    if (report) {
      body.append('report', report);
    }
    if (layer) {
      body.append('layer', layer);
    }
    return this.http.post<ProjectUpload>(`${this.base}/${projectId}/uploads`, body, { context });
  }

  /** Validates a report and returns what the server read in it. Nothing is registered. */
  previewReport(projectId: number, report: File, context?: HttpContext): Observable<ReportPreview> {
    const body = new FormData();
    body.append('report', report);
    return this.http.post<ReportPreview>(`${this.base}/${projectId}/reports/previews`, body, { context });
  }
}
