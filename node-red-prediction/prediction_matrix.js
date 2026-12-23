module.exports = function(RED) {

    function PredictionMatrixNode(config) {
        RED.nodes.createNode(this,config);
        var node     = this;
        var context  = this.context();
        this.hourParts      = Number( config.hourParts ?? 2 );
        this.valueDefault   = Number( config.valueDefault ?? 90 );
        this.valueTrigger   = Number( config.valueTrigger ?? 40 );
        this.valueThreshold = Number( config.valueThreshold ?? 140 );
        this.dayFactor      = Number( config.dayFactor ?? 0.98 );
        this.contextStore   = config.contextStore ?? "none";
        resetData();
        node.status( "" );
        if( node.contextStore !== "none" )
        {
            context.get( "data", node.contextStore, function(err,value)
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
                        let help = true;
                        for( const m in value.matrices )
                        {
                            for( const d of value.matrices[m] )
                            {
                                help &&= d.length == node.hourParts*24;
                            }
                        }
                        if( help )
                        {
                            node.data = value;
                        }
                    }
                }
            } );
        }
        setTimeout( function() { node.receive({ topic: "init" }); }, 250 );

        function resetData()
        {
            node.data = { mode:null, blocked:null, matrices:{} };
        }

        node.on('input', function(msg,send,done) {
            console.log(msg.topic);
            if( msg.payload === null || typeof msg.payload == "string" )
            {
                node.data.mode = msg.payload;
            }
            if( node.data.mode )
            {
                const now  = Temporal.Now.zonedDateTimeISO();
                const day  = now.dayOfWeek - 1;
                const time = Math.floor( node.hourParts * ( now.hour + now.minute / 60 ) );

                let matrix = node.data.matrices[node.data.mode];
                if( matrix === undefined )
                {
                    node.data.matrices[node.data.mode] = matrix = Array(
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault ),
                        Array( node.hourParts * 24 ).fill( node.valueDefault )
                    );
                }

                let color = "gray";
                switch( msg.topic )
                {
                    case "init":
                    case "setMode":
                        node.data.blocked = false;
                        break;
                    case "reset":
                        resetData();
                        break;
                    case "cyclic":
                        if( matrix[day][time] > node.valueThreshold )
                        {
                            color = "green";
                            send( { topic:node.data.mode, payload:true } );
                            node.data.blocked = true;
                        }
                        else
                        {
                            node.data.blocked = false;
                        }
                        break;
                    case "newDay":
                        for( const t in matrix[day] )
                        {
                            matrix[day][t] = Math.floor( matrix[day][t] * node.dayFactor );
                        }
                        break;
                    case "trigger":
                        if( ! node.data.blocked )
                        {
                            matrix[day][time] = Math.min( matrix[day][time] + node.valueTrigger, 255 );
                        }
                        else
                        {
                            node.warn( "output blocked" );
                        }
                        break;
                    case "state":
                        if( ! msg.payload )
                        {
                            node.data.blocked = false;
                        }
                        break;
                    default:
                        node.error( "unknown command: "+msg.topic );
                }

                if( node.contextStore != "none" )
                {
                    context.set( "data", node.data, node.contextStore );
                }
                node.status({ fill: color, shape: "dot", text: matrix[day][time] });
            }
            else
            {
                node.status({ fill: "red", shape: "dot", text: "no mode" });
            }
            done();
        });
    }

    RED.nodes.registerType( "predictionMatrix", PredictionMatrixNode );
}
