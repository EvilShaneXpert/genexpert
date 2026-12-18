#!/usr/bin/env Rscript
#
# Local REST API over cached f2 blocks (transport only; logic is in handlers.R).
#
#   Rscript backend/api.R --f2 f2cache --db genexpert.db
#   Rscript backend/api.R --f2 f2cache --port 8787
#
# Binds to 127.0.0.1 only. There is no authentication, so it must not be
# exposed on a network interface: anything that can reach the port can run
# population models and read the sample database.
#
# NEEDS plumber, which needs httpuv, which ships a DLL. On a Windows machine
# with Smart App Control on, that DLL is blocked ("An Application Control policy
# has blocked this file") whether prebuilt or compiled locally, and plumber then
# cannot load at all. See backend/README.md. The handlers do not depend on it.

if (!suppressWarnings(requireNamespace("plumber", quietly = TRUE))) {
  cat("error: plumber could not be loaded.\n", file = stderr())
  cat("  install.packages('plumber'); on Windows with Smart App Control, httpuv's\n", file = stderr())
  cat("  DLL may be blocked, in which case this transport cannot run.\n", file = stderr())
  quit(status = 1)
}

here <- dirname(normalizePath(sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE)[1])))
source(file.path(here, "handlers.R"))

# ----------------------------------------------------------------- server

# Who may call this from a browser. The delivered app is a local HTML file, and
# a page opened from disk sends `Origin: null`, so that has to be allowed or the
# app could never reach its own backend. It is a weak origin (sandboxed iframes
# send it too), which is acceptable because the API is read-only statistics and
# loopback-only; it is NOT acceptable to widen this to `*`, which would let any
# website you visit read your sample database through the browser.
ALLOWED_ORIGINS <- c("null", "http://127.0.0.1:5173", "http://localhost:5173",
                     "http://127.0.0.1:4173", "http://localhost:4173")

pr <- plumber::pr()

pr <- plumber::pr_filter(pr, "cors", function(req, res) {
  origin <- req$HTTP_ORIGIN
  if (!is.null(origin) && origin %in% ALLOWED_ORIGINS) {
    res$setHeader("Access-Control-Allow-Origin", origin)
    res$setHeader("Vary", "Origin")
  }
  if (identical(req$REQUEST_METHOD, "OPTIONS")) {
    res$setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    res$setHeader("Access-Control-Allow-Headers", "Content-Type")
    # Chrome asks this of a page reaching a loopback address.
    res$setHeader("Access-Control-Allow-Private-Network", "true")
    res$status <- 204L
    return(list())
  }
  plumber::forward()
})

pr <- plumber::pr_get(pr, "/health", h_health)
pr <- plumber::pr_get(pr, "/populations", h_populations)
pr <- plumber::pr_post(pr, "/f2-matrix", h_f2_matrix)
pr <- plumber::pr_post(pr, "/outgroup-f3", h_outgroup_f3)
pr <- plumber::pr_post(pr, "/f4", h_f4)
pr <- plumber::pr_post(pr, "/qpadm", h_qpadm)
pr <- plumber::pr_get(pr, "/export-script", h_export, serializer = plumber::serializer_text())

pr <- plumber::pr_set_error(pr, function(req, res, err) {
  res$status <- 500L
  list(error = conditionMessage(err))
})

cat("listening on http://127.0.0.1:", ARGS$port, "  (loopback only; do not expose this port)\n", sep = "")
plumber::pr_run(pr, host = "127.0.0.1", port = ARGS$port, docs = FALSE, quiet = TRUE)
