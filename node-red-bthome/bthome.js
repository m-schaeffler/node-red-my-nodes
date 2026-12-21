const Crypto  = require( 'node:crypto' );
const Tools   = require( './tools.js' );
const Rawdata = require( "./rawdata.js" );
const BtEvent = require( "./btevent.js" );

class TypeIds {
    static bluButton    =  1;
    static bluDW        =  2;
    static bluRemote    =  9;
    static bluDwZb      = 20;
    static bluDwMini    = 32;
    static bluDwOutdoor = 33;
    static bluMcbFirst  = 0x201A;
    static bluMcbLast   = 0x203F;
}
class DeviceNames {
    static 0x01 = "SBBT-002C";
    static 0x02 = "SBDW-002C";
    static 0x03 = "SBHT-003C";
    static 0x05 = "SBHT-003C";
    static 0x06 = "SBBT-004CEU";
    static 0x07 = "SBBT-004CUS";
    static 0x08 = "SBTR-001AEU";
    static 0x09 = "SBRC-005B";
    static 0x0A = "SBDI-003E";
    static 0x0B = "SBWS-90CM";
    static 0x0C = "SBHT-103C";
    static 0x11 = "SBHT-203C";
    static 0x13 = "SBMO-103Z"
    static 0x14 = "SBDW-103C";
    static 0x15 = "SBBT-104CEU"
    static 0x16 = "SBBT-104CUS";
    static 0x17 = "SBBT-102C";
    static 0x18 = "SBRK-002C";
    static 0x20 = "SBDW-203C";
    static 0x21 = "SBDW-302C";
    static 0x28 = "SBBT-102CEU";
    static 0x29 = "SBCO2-104A";
    static 0x31 = "SBSN-001B";
    static 0x1827 = "SMSN-0031ZL";
    static 0x201A = "SBCB-01PXNEUB6";
    static 0x201B = "SBCB-01PXNEUB10";
    static 0x201C = "SBCB-01PXNEUB13";
    static 0x201D = "SBCB-01PXNEUB16";
    static 0x201E = "SBCB-01PXNEUB20";
    static 0x201F = "SBCB-01PXNEUB25";
    static 0x203A = "SBCB-01PXNEUC6";
    static 0x203B = "SBCB-01PXNEUC10";
    static 0x203C = "SBCB-01PXNEUC13";
    static 0x203D = "SBCB-01PXNEUC16";
    static 0x203E = "SBCB-01PXNEUC20";
    static 0x203F = "SBCB-01PXNEUC25";
    //static 0x = "SBMS-001A";
}
Object.freeze( TypeIds );
Object.freeze( DeviceNames );

module.exports = function(RED) {

    function BtHomeNode(config) {
        RED.nodes.createNode(this,config);
        var node = this;
        this.flowcontext  = this.context().flow;
        this.devices      = JSON.parse( config.devices ?? "{}" );
        this.counterMode  = config.counterMode  ?? "none";
        this.statusPrefix = config.statusPrefix ? config.statusPrefix+'/' : "";
        this.eventPrefix  = config.eventPrefix  ? config.eventPrefix +'/' : "";
        this.contextVar   = config.contextVar   ?? "bthome";
        this.contextStore = config.contextStore ?? "none";
        this.batteryState = Boolean( config.batteryState );
        this.motionState  = Boolean( config.motionState );
        this.data         = {};
        this.statistics   = { ok:0, dup:0, old:0, err:0 };
        node.status( "" );
        if( node.contextStore !== "none" )
        {
            node.flowcontext.get( node.contextVar, node.contextStore, function(err,value)
            {
                if( err )
                {
                    node.error( err );
                }
                else
                {
                    //console.log( "context read", value );
                    if( value !== undefined )
                    {
                        node.data = value;
                    }
                }
            } );
            node.flowcontext.set( node.contextVar+"-stat", node.statistics );
        }
        for( const mac in node.devices )
        {
            const device = node.devices[mac];
            try
            {
                device.key = Tools.key2bytes( device.key );
            }
            catch( e )
            {
                node.log( mac + e.message );
                device.key = null;
            }
            if( mac !== mac.toLowerCase() )
            {
                console.log( `BT addresses must be lower case: ${mac}` );
                node.error( `BT addresses must be lower case: ${mac}` );
            }
        }

        node.on('input', function(msg,send,done) {
            if( msg.resync )
            {
                for( const t in node.data )
                {
                    node.data[t].pid = null;
                }
                if( node.contextStore !== "none" )
                {
                    node.flowcontext.set( node.contextVar, node.data, node.contextStore );
                }
                done();
                return;
            }
            if( ! Array.isArray( msg.payload?.data ) )
            {
                node.statistics.err++;
                done( "msg.payload.data must be an Array!" );
                return;
            }
            if( msg.payload.addr )
            {
                msg.payload.addr = msg.payload.addr.toLowerCase();
            }

            function checkMsg()
            {
                if( name === undefined )
                {
                    throw new Error( "unknown BT-Home " + msg.payload.addr );
                }
                else if( version !== 2 )
                {
                    throw new Error( "wrong BT-Home version " + version );
                }
                else if( encrypted && !node.devices[msg.payload.addr].key )
                {
                    throw new Error( name + " encryption key needed" );
                }
                else if( (!encrypted) && node.devices[msg.payload.addr].key )
                {
                    throw new Error( name + " encrypted messages needed" );
                }
            }

            function decryptMsg()
            {
                const mac        = Tools.mac2bytes( msg.payload.addr );
                const ciphertext = Buffer.from( rawdata.slice( 0, -8 ) );
                const counter    = rawdata.slice( -8, -4 );
                const counterInt = counter[0] | (counter[1]<<8) | (counter[2]<<16) | (counter[3]<<24);
                switch( node.counterMode )
                {
                    case "rising":
                        if( counterInt > ( item.lastCounter ?? -1 ) )
                        {
                            item.lastCounter = counterInt;
                        }
                        else
                        {
                            throw new Error( "bthome "+msg.payload.gateway+" "+name+" "+counterInt+" <= "+item.lastCounter );
                        }
                        break;
                    case "time":
                        const deltaTime = msgTime - counterInt*1000;
                        if( deltaTime > 30000 || deltaTime < -15000 )
                        {
                            throw new Error( "bthome "+msg.payload.gateway+" "+name+" "+(new Date(counterInt*1000))+" "+deltaTime );
                        }
                        break;
                }
                const mic        = Buffer.from( rawdata.slice( -4 ) );
                const nonce      = Buffer.from( mac.concat( Tools.uuid16, dib, counter ) );
                const decipher   = Crypto.createDecipheriv( "aes-128-ccm", node.devices[msg.payload.addr].key, nonce, { authTagLength: 4 } );
                decipher.setAuthTag( mic );
                rawdata = Array.from( decipher.update( ciphertext ) );
                decipher.final();
            }

            function decodeMsg()
            {
                let counter = {};

                function setData(name,value)
                {
                    item.data ??= {};
                    counter[name] ??= 0;
                    if( Array.isArray( item.data[name] ) )
                    {
                        item.data[name][counter[name]] = value;
                    }
                    else
                    {
                        if( counter[name] === 0 )
                        {
                            item.data[name] = value;
                        }
                        else
                        {
                            item.data[name] = [ item.data[name], value ];
                        }
                    }
                    counter[name]++;
                }

                rawdata = new Rawdata( rawdata );
                while( rawdata.length() > 0 )
                {
                    const id = rawdata.getUInt8();
                    switch( id )
                    {
                        case 0x00:
                            pid = rawdata.getUInt8();
                            break;
                        case 0x01:
                            if( node.batteryState )
                            {
                                setData( "battery", rawdata.getUInt8() );
                                delete item.battery;
                            }
                            else
                            {
                                item.battery = rawdata.getUInt8();
                                delete item.data?.battery;
                            }
                            item.lowBattery ??= false;
                            break;
                        case 0x04:
                            setData( "pressure", rawdata.getUInt24() / 100 );
                            break;
                        case 0x05:
                            setData( "lux", rawdata.getUInt24() / 100 );
                            break;
                        case 0x06:
                            setData( "mass", rawdata.getUInt16() / 100 );
                            break;
                        case 0x08:
                            setData( "dewpoint", rawdata.getInt16() / 100 );
                            break;
                        case 0x0C:
                            if( node.batteryState )
                            {
                                setData( "voltage", rawdata.getUInt16() / 1000 );
                                delete item.voltage;
                            }
                            else
                            {
                                item.voltage = rawdata.getUInt16() / 1000;
                                delete item.data?.voltage;
                            }
                            break;
                        case 0x1E:
                            setData( "light", rawdata.getUInt8() );
                            break;
                        case 0x20:
                            setData( "moisture", Boolean( rawdata.getUInt8() ) );
                            break;
                        case 0x21:
                          {
                            const event = Boolean( rawdata.getUInt8() );
                            if( node.motionState )
                            {
                                setData( "motion", event );
                            }
                            else
                            {
                                events.pushEvent( "motion", event ? "motion" : "" );
                            }
                            break;
                          }
                        case 0x26:
                            setData( "problem", Boolean( rawdata.getUInt8() ) );
                            break;
                        case 0x2C:
                            setData( "vibration", Boolean( rawdata.getUInt8() ) );
                            break;
                        case 0x2D:
                          {
                            let state = rawdata.getUInt8();
                            if( item.typeId === TypeIds.bluDW || item.typeId === TypeIds.bluDwZb || item.typeId === TypeIds.bluDwOutdoor || item.typeId === TypeIds.bluDwMini )
                            {
                                state = Boolean( state );
                            }
                            setData( "state", state );
                            break;
                          }
                        case 0x2E:
                            setData( "humidity", rawdata.getUInt8() );
                            break;
                        case 0x2F:
                            setData( "moisture", rawdata.getUInt8() );
                            break;
                        case 0x3A:
                            events.pushEvent( "button", rawdata.getEnum( ["","S","SS","SSS","L"] ) );
                            break;
                        case 0x3C:
                          {
                            const dimmer = rawdata.getUInt8();
                            let   data   = rawdata.getUInt8();
                            switch( dimmer )
                            {
                                case 0: data = 0;     break;
                                case 1: data = -data; break;
                            }
                            events.pushEvent( "dimmer", "dimmer", data );
                            break;
                          }
                        case 0x3F:
                            setData( "tilt", rawdata.getInt16() / 10 );
                            break;
                        case 0x40:
                          {
                            const distance = rawdata.getUInt16();
                            setData( "distance", distance != 0 ? distance : null );
                            break;
                          }
                        case 0x43:
                            setData( "current", rawdata.getUInt16() / 1000 );
                            break;
                        case 0x44:
                            setData( "wind", rawdata.getUInt16() / 100 );
                            break;
                        case 0x45:
                            setData( "temperature", rawdata.getInt16() / 10 );
                            break;
                        case 0x46:
                            setData( "uv", rawdata.getUInt8() / 10 );
                            break;
                        case 0x4A:
                            setData( "voltage", rawdata.getUInt16() / 10 );
                            break;
                        case 0x4D:
                            setData( "energy", rawdata.getUInt32() );
                            break;
                        case 0x53:
                            setData( "text", rawdata.getBuffer().toString() );
                            break;
                        case 0x54:
                            setData( "raw", rawdata.getBuffer() );
                            break;
                        case 0x59:
                            setData( "count", rawdata.getInt8() );
                            break;
                        case 0x5C:
                            setData( "power", rawdata.getUInt32() / 100 );
                            break;
                        case 0x5E:
                            setData( "direction", rawdata.getUInt16() / 100 );
                            break;
                        case 0x5F:
                            setData( "precipitation", rawdata.getUInt16() / 10 );
                            break;
                        case 0x60:
                            setData( "channel", rawdata.getUInt8() + 1 );
                            break;
                        case 0x64:
                            setData( "lightLevel", rawdata.getUInt8() );
                            break;
                        case 0x66:
                            setData( "frequency", rawdata.getUInt16() / 100 );
                            break;
                        case 0xF0:
                            item.typeId = rawdata.getUInt16() & 0xF0FF;
                            item.model  = DeviceNames[item.typeId] ?? null;
                            break;
                        case 0xF1:
                            item.version = {
                                sub:   rawdata.getUInt8(),
                                patch: rawdata.getUInt8(),
                                minor: rawdata.getUInt8(),
                                major: rawdata.getUInt8()
                            };
                            break;
                        case 0xF2:
                            item.version = {
                                patch: rawdata.getUInt8(),
                                minor: rawdata.getUInt8(),
                                major: rawdata.getUInt8()
                            };
                            break;
                        default:
                            node.warn( "unknown BT-Home id " + id );
                            rawdata.reset();
                    }
                }
                if( item.typeId === TypeIds.bluRemote && item.data?.tilt )
                {
                    events.pushEvent( "rotation", "rotation", item.data.tilt );
                    delete item.data.tilt;
                }
                else if( item.typeId >= TypeIds.bluMcbFirst && item.typeId <= TypeIds.bluMcbLast && item.data?.voltage !== undefined && item.data?.raw !== undefined )
                {
                    let output;
                    let out_errors = [];
                    if( item.data.voltage )
                    {
                        output = true;
                    }
                    else
                    {
                        output = false;
                        if( item.data.raw[1] & 1 )
                        {
                            out_errors.push( "overcurrent" );
                        }
                        if( item.data.raw[1] & 2 )
                        {
                            out_errors.push( "overvoltage" );
                        }
                        if( item.data.raw[1] & 4 )
                        {
                            out_errors.push( "overpower" );
                        }
                        if( item.data.raw[1] & 8 )
                        {
                            out_errors.push( "software" );
                        }
                        if( item.data.raw[1] & 16 )
                        {
                            out_errors.push( "MCB" );
                        }
                    }
                    setData( "output", output );
                    setData( "out_errors", out_errors );
                }
            }

            function checkPid()
            {
                const battery = ( node.batteryState ? item.data?.battery : item.battery );
                if( pid !== null && pid < item.pid )
                {
                    if( pid <= 8 )
                    {
                        if( item.pid >= 255-8 )
                        {
                            // overflow
                            console.log( `${name}: pid overflow` )
                        }
                        else
                        {
                            // reboot or power on
                            const now = Date.now();
                            console.log( `${name}: rebooted`, item.reboot, pid );
                            node.log( `${name}: rebooted` );
                            if( item.reboot )
                            {
                                const delta   = now - item.reboot;
                                console.log( " ", delta, battery )
                                if( delta < 24*3600*1000 && battery < 66 )
                                {
                                    node.warn( `${name}: 2nd reboot in 24h!` );
                                    item.lowBattery = true;
                                }
                            }
                            item.reboot = now;
                        }
                    }
                    else
                    {
                        // outdated message
                        node.statistics.old++;
                        if( pid < item.pid - 1 )
                        {
                            node.warn( `old ble message ${name} from ${msg.payload.gateway} dropped, ${pid} < ${item.pid}` );
                        }
                        return false;
                    }
                }
                if( item.lowBattery && battery > 85 )
                {
                    node.warn( `${name}: battery fine again` );
                    item.lowBattery = false;
                }
                if( msg.payload.gateway )
                {
                    item.gw[msg.payload.gateway] = {
                        time: msgTime,
                        rssi: msg.payload.rssi ?? null
                    };
                    for( const g in item.gw )
                    {
                        if( item.gw[g].time < msgTime - 24*3600*1000 )
                        {
                            delete item.gw[g];
                        }
                    }
                }
                if( pid !== null && pid !== item.pid )
                {
                    node.statistics.ok++;
                    return true;
                }
                else
                {
                    node.statistics.dup++;
                    return false;
                }
            }

            function newMessage()
            {
                item.time      = msgTime;
                item.pid       = pid;
                item.encrypted = encrypted;
                if( node.contextStore !== "none" )
                {
                    node.flowcontext.set( node.contextVar, node.data, node.contextStore );
                }
                node.status( name );
                send( [
                    item.data ? { topic:node.statusPrefix+name, payload:item.data } : null,
                    events.eventMessages( name, item.data )
                ] );
            }

            const name      = node.devices[msg.payload.addr]?.topic;
            const msgTime   = msg.payload.time ?? Date.now()
            const dib       = msg.payload.data[0];
            let   rawdata   = msg.payload.data.slice( 1 );
            const encrypted = Boolean( dib & 0x1 );
            const version   = dib >> 5;
            let   pid       = null;
            let   item      = node.data[name];
            let   events;

            try
            {
                checkMsg();
                if( item == undefined )
                {
                    item = { pid: null, typeId: null, gw: {} };
                    node.data[name] = item;
                }
                if( encrypted )
                {
                    decryptMsg();
                }
                events = new BtEvent( node.eventPrefix, item );
                decodeMsg();
                if( checkPid() )
                {
                    newMessage();
                }
                done();
            }
            catch( e )
            {
                node.statistics.err++;
                done( e.message );
            }
        });
    }

    RED.nodes.registerType( "bthome", BtHomeNode );
}
