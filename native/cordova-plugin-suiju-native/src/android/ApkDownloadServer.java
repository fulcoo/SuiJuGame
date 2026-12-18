package com.suiju.nativebridge;

import fi.iki.elonen.NanoHTTPD;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Minimal single-route HTTP server strictly for distributing the currently installed Universal APK.
 * Prevents directory traversal or arbitrary filesystem exposure by ignoring arbitrary paths.
 */
public class ApkDownloadServer extends NanoHTTPD {
    private final File apkFile;
    private final String expectedApkPath;
    private final String expectedInfoPath;
    private final String downloadFileName;
    private final String versionName;
    private final long versionCode;

    public ApkDownloadServer(
        int port,
        String token,
        File apkFile,
        String versionName,
        long versionCode
    ) {
        super(port);
        setServerSocketFactory(LanServerSocket::new);
        this.apkFile = apkFile;
        this.expectedApkPath = "/apk/" + token + "/SuiJuGame.apk";
        this.expectedInfoPath = "/apk/" + token + "/info";
        this.versionName = versionName;
        this.versionCode = versionCode;
        this.downloadFileName = "SuiJuGame-v" + versionName + ".apk";
    }

    public String getExpectedApkPath() {
        return expectedApkPath;
    }

    @Override
    public Response serve(IHTTPSession session) {
        Method method = session.getMethod();
        String uri = session.getUri();

        if (Method.OPTIONS.equals(method)) {
            Response res = newFixedLengthResponse(Response.Status.NO_CONTENT, "text/plain", "");
            addCorsHeaders(res);
            return res;
        }

        if (!Method.GET.equals(method) && !Method.HEAD.equals(method)) {
            Response res = newFixedLengthResponse(Response.Status.METHOD_NOT_ALLOWED, "text/plain", "Method Not Allowed");
            addCorsHeaders(res);
            return res;
        }

        if (expectedInfoPath.equals(uri)) {
            try {
                JSONObject info = new JSONObject();
                info.put("versionName", versionName);
                info.put("versionCode", versionCode);
                info.put("sizeBytes", apkFile.length());
                info.put("fileName", downloadFileName);
                info.put("downloadPath", expectedApkPath);
                Response res = newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", info.toString());
                addCorsHeaders(res);
                return res;
            } catch (Exception e) {
                return newFixedLengthResponse(Response.Status.INTERNAL_ERROR, "text/plain", e.getMessage());
            }
        }

        if (!expectedApkPath.equals(uri)) {
            Response res = newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not Found");
            addCorsHeaders(res);
            return res;
        }

        if (!apkFile.exists() || !apkFile.isFile()) {
            Response res = newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "APK Unavailable");
            addCorsHeaders(res);
            return res;
        }

        long fileLen = apkFile.length();
        String mimeType = "application/vnd.android.package-archive";

        if (Method.HEAD.equals(method)) {
            Response res = newFixedLengthResponse(Response.Status.OK, mimeType, "");
            res.addHeader("Content-Length", String.valueOf(fileLen));
            res.addHeader("Accept-Ranges", "bytes");
            res.addHeader("Content-Disposition", "attachment; filename=\"" + downloadFileName + "\"");
            addCorsHeaders(res);
            return res;
        }

        try {
            String rangeHeader = session.getHeaders().get("range");
            long startFrom = 0;
            long endAt = fileLen - 1;

            if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                String rangeValue = rangeHeader.substring("bytes=".length()).trim();
                int minus = rangeValue.indexOf('-');
                if (rangeValue.contains(",") || minus < 0) {
                    Response res = newFixedLengthResponse(Response.Status.RANGE_NOT_SATISFIABLE, "text/plain", "");
                    res.addHeader("Content-Range", "bytes */" + fileLen);
                    addCorsHeaders(res);
                    return res;
                }
                try {
                    if (minus == 0) {
                        long suffixLen = Long.parseLong(rangeValue.substring(1).trim());
                        if (suffixLen <= 0) {
                            throw new NumberFormatException("Non-positive suffix range");
                        }
                        startFrom = Math.max(0, fileLen - suffixLen);
                        endAt = fileLen - 1;
                    } else {
                        startFrom = Long.parseLong(rangeValue.substring(0, minus).trim());
                        String endStr = rangeValue.substring(minus + 1).trim();
                        if (!endStr.isEmpty()) {
                            endAt = Math.min(Long.parseLong(endStr), fileLen - 1);
                        }
                    }
                } catch (NumberFormatException nfe) {
                    Response res = newFixedLengthResponse(Response.Status.RANGE_NOT_SATISFIABLE, "text/plain", "");
                    res.addHeader("Content-Range", "bytes */" + fileLen);
                    addCorsHeaders(res);
                    return res;
                }
                if (startFrom < 0 || startFrom >= fileLen || startFrom > endAt) {
                    Response res = newFixedLengthResponse(Response.Status.RANGE_NOT_SATISFIABLE, "text/plain", "");
                    res.addHeader("Content-Range", "bytes */" + fileLen);
                    addCorsHeaders(res);
                    return res;
                }
                long contentLen = endAt - startFrom + 1;
                FileInputStream fis = new FileInputStream(apkFile);
                try {
                    long skipped = 0;
                    while (skipped < startFrom) {
                        long s = fis.skip(startFrom - skipped);
                        if (s <= 0) break;
                        skipped += s;
                    }
                } catch (IOException skipErr) {
                    try {
                        fis.close();
                    } catch (IOException ignored) {}
                    throw skipErr;
                }
                Response res = newFixedLengthResponse(Response.Status.PARTIAL_CONTENT, mimeType, fis, contentLen);
                res.addHeader("Content-Length", String.valueOf(contentLen));
                res.addHeader("Content-Range", String.format(Locale.US, "bytes %d-%d/%d", startFrom, endAt, fileLen));
                res.addHeader("Accept-Ranges", "bytes");
                res.addHeader("Content-Disposition", "attachment; filename=\"" + downloadFileName + "\"");
                addCorsHeaders(res);
                return res;
            }

            InputStream fis = new FileInputStream(apkFile);
            Response res = newFixedLengthResponse(Response.Status.OK, mimeType, fis, fileLen);
            res.addHeader("Content-Length", String.valueOf(fileLen));
            res.addHeader("Accept-Ranges", "bytes");
            res.addHeader("Content-Disposition", "attachment; filename=\"" + downloadFileName + "\"");
            addCorsHeaders(res);
            return res;
        } catch (IOException e) {
            return newFixedLengthResponse(Response.Status.INTERNAL_ERROR, "text/plain", "Failed to read APK");
        }
    }

    private void addCorsHeaders(Response res) {
        res.addHeader("Access-Control-Allow-Origin", "*");
        res.addHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
        res.addHeader("Cache-Control", "no-store");
    }
}
