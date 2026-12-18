package com.suiju.nativebridge;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.UnknownHostException;

/** NanoHTTPD 2.3.1 calls getHostName() before reading any request. Give it
 * the numeric peer name so offline LANs never wait for a reverse DNS lookup. */
public final class LanServerSocket extends ServerSocket {
    public LanServerSocket() throws IOException {
        super();
    }

    @Override
    public Socket accept() throws IOException {
        Socket peer = new Socket() {
            @Override
            public InetAddress getInetAddress() {
                InetAddress ip = super.getInetAddress();
                if (ip == null) return null;
                try {
                    return InetAddress.getByAddress(ip.getHostAddress(), ip.getAddress());
                } catch (UnknownHostException impossible) {
                    return ip;
                }
            }
        };
        implAccept(peer);
        return peer;
    }
}
