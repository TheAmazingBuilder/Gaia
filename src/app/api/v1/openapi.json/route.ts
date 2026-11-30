import { NextResponse } from "next/server";

/** I14 — documentation OpenAPI de l'API publique v1 (auth : session ou clé API). */
export async function GET() {
  return NextResponse.json({
    openapi: "3.1.0",
    info: {
      title: "Gaïa API",
      version: "1.0.0",
      description:
        "API personnelle Gaïa. Authentification : cookie de session (app web) ou clé API `Authorization: Bearer gaia_…` (portées read/write, créées dans Settings).",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        apiKey: { type: "http", scheme: "bearer", bearerFormat: "gaia_…" },
      },
    },
    security: [{ apiKey: [] }],
    paths: {
      "/gaia/search": {
        get: {
          summary: "Recherche plein texte (notes + fichiers), paginée",
          parameters: [
            { name: "q", in: "query", schema: { type: "string" } },
            { name: "page", in: "query", schema: { type: "integer" } },
            { name: "pageSize", in: "query", schema: { type: "integer" } },
          ],
          responses: { "200": { description: "Résultats classés par pertinence" } },
        },
      },
      "/gaia/notes": {
        get: {
          summary: "Liste des notes (filtres view/folderId/tagId/q/sort, pagination)",
          responses: { "200": { description: "Page de notes" } },
        },
        post: {
          summary: "Créer une note (portée write)",
          responses: { "201": { description: "Note créée" } },
        },
      },
      "/gaia/notes/{id}": {
        get: {
          summary: "Note complète avec ses blocs",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Note" }, "404": { description: "Introuvable" } },
        },
        patch: {
          summary: "Mettre à jour une note (portée write, CAS via expectedUpdatedAt)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Note mise à jour" } },
        },
        delete: {
          summary: "Envoyer une note à la corbeille (portée write)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Note supprimée (soft delete)" } },
        },
      },
      "/gaia/tasks": {
        get: { summary: "Liste des tâches", responses: { "200": { description: "Tâches" } } },
        post: { summary: "Créer une tâche", responses: { "201": { description: "Tâche créée" } } },
      },
      "/gaia/files": {
        get: { summary: "Liste des fichiers", responses: { "200": { description: "Fichiers" } } },
      },
      "/gaia/clip": {
        post: {
          summary: "Clipper une page web ou du texte vers une note (portée write)",
          responses: { "201": { description: "Note créée depuis le clip" } },
        },
      },
    },
  });
}
