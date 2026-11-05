module.exports = function(RED) {
    var tools = require('./tools.js');

    function HysteresisEdgeNode(config) {
        RED.nodes.createNode(this,config);
        //this.config = config;
        var node    = this;
        var context = this.context();
        this.topic          = config.topic ?? "";
        this.property       = config.property ?? "payload";
        this.propertyType   = config.propertyType ?? "msg";
        this.threshold_rise = Number( config.threshold_raise );
        this.threshold_fall = Number( config.threshold_fall );
        this.outputRise     = config.outputRise ?? "true";
        this.outputRiseType = config.outputRiseType ?? "bool";
        this.outputFall     = config.outputFall ?? "false";
        this.outputFallType = config.outputFallType ?? "bool";
        this.noInit         = Boolean( config.noInit );
        this.showState      = Boolean( config.showState );
        if( this.propertyType === "jsonata" )
        {
            try {
                this.propertyPrepared = RED.util.prepareJSONataExpression( this.property, this );
            }
            catch (e) {
                node.error(RED._("debug.invalid-exp", {error: this.property}));
                return;
            }
        }
        node.status( "" );

        node.on('input', function(msg,send,done) {

            function msgSetEdge(msg,edge)
            {
                RED.util.evaluateNodeProperty( edge ? node.outputRise : node.outputFall, edge ? node.outputRiseType : node.outputFallType, node, msg, function(err,result){
                    msg.payload = result;
                    msg.edge    = edge ? "rising" : 'falling';
                    send( msg );
                } );
            }

            let data = context.get( "data" ) ?? {};
            if( msg.invalid )
            {
                done();
            }
            else if( msg.reset || msg.topic==="init" )
            {
                context.set( "data", {} );
                node.status( "" );
                done();
            }
            else if( msg.query || msg.topic==="query" )
            {
                for( const i in data )
                {
                    let help = { topic: i, query: true };
                    msgSetEdge( help, data[i].edge );
                }
                done();
            }
            else
            {
                function getPayload(callback)
                {
                    if( node.propertyPrepared )
                    {
                        RED.util.evaluateJSONataExpression( node.propertyPrepared, msg, function(err, value)
                        {
                            if( err )
                            {
                                done( err.message );
                            }
                            else
                            {
                                callback( value );
                            }
                        } );
                    }
                    else
                    {
                        callback( RED.util.getMessageProperty( msg, node.property ) );
                    }
                }
                getPayload( function(value)
                {
                    msg.value = Number( value );
                    if( node.topic )
                    {
                        msg.topic = node.topic;
                    }
                    let status = { fill:data[msg.topic]?.status??"gray", shape:"dot", text:tools.formatNumber( msg.value ) };

                    if( ! isNaN( msg.value ) )
                    {
                        const last = data[msg.topic]?.edge;

                        function sendMsg(edge)
                        {
                            status.fill = edge ? "yellow" : "blue";
                            data[msg.topic] = { edge:edge, status:status.fill };
                            context.set( "data", data );
                            if( last !== undefined || ! node.noInit )
                            {
                                msg.init = last === undefined;
                                msgSetEdge( msg, edge );
                            }
                        }

                        if( msg.value > node.threshold_rise && last !== true )
                        {
                            sendMsg( true );
                        }
                        else if( msg.value < node.threshold_fall && last !== false )
                        {
                            sendMsg( false );
                        }
                    }
                    else
                    {
                        status.fill = "red";
                        status.text = "not a Number";
                    }

                    if( node.showState )
                    {
                        node.status( status );
                    }
                    done();
                } );
            }
        });
    }

    RED.nodes.registerType("hysteresisEdge",HysteresisEdgeNode);
}
