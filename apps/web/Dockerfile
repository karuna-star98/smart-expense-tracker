# build context = repository root
FROM node:20-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/ui/package.json packages/ui/
RUN npm install --workspace @expense/web --workspace @expense/ui --include-workspace-root=false
COPY apps/web apps/web
COPY packages/ui packages/ui
ARG VITE_API=http://localhost:3001
ENV VITE_API=$VITE_API
RUN npm run build -w @expense/web

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
