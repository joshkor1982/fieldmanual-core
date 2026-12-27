# Serves a built field manual site with nginx as a user that is not root, on
# port 8080. The image holds only the web server and the site's files.
#
# The site's files come from a named build context, so the image can be built
# from any site without copying this file into it. `fieldmanual container`
# runs the build for you:
#   docker build --build-context site=<site>/dist -t <name>:<tag> <core>/container
FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=site . /usr/share/nginx/html
EXPOSE 8080
