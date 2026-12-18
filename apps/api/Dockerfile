# Build context: repository root. Builds the API and generates the Prisma client inside the image.
# Requires network access to binaries.prisma.sh during `prisma generate`.
FROM node:20-alpine AS build
WORKDIR /repo
COPY . .
RUN npm ci
RUN npm run build -w packages/shared \
 && npx prisma generate --schema apps/api/prisma/schema.prisma \
 && npm run build -w apps/api

FROM node:20-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/package.json ./package.json
COPY --from=build /repo/packages/shared ./packages/shared
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/prisma ./apps/api/prisma
COPY --from=build /repo/apps/api/package.json ./apps/api/package.json
USER node
EXPOSE 4000
# Apply committed migrations (never `migrate dev` in production), then start.
CMD ["sh", "-c", "npx prisma migrate deploy --schema apps/api/prisma/schema.prisma && node apps/api/dist/main.js"]
